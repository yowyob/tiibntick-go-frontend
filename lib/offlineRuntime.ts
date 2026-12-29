'use client'

import { createIndexedDbStore, indexedDbAvailable } from '@/lib/offlineQueueIdb'
import { createMemoryStore } from '@/lib/offlineQueue'
import { createOfflineDeliveries, type OfflineDeliveries } from '@/services/offlineDeliveries'
import { createProofVault, type ProofVault } from '@/lib/proofVault'
import { withEncryptedBlobs, protectExistingBlobs, purgeEncryptedBlobs } from '@/lib/encryptedStore'
import { askForVaultCode } from '@/lib/proofVaultUi'

const DEVICE_KEY = 'tnt_device_id'
export const QUEUE_EVENT = 'tnt-offline-queue-changed'

function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem(DEVICE_KEY, id)
    }
    return id
  } catch {
    return 'unknown'
  }
}

const cache = new Map<string, OfflineDeliveries>()
const vaults = new Map<string, ProofVault>()
const rawStores = new Map<string, ReturnType<typeof createIndexedDbStore>>()

const cryptoAvailable = () => typeof crypto !== 'undefined' && !!crypto.subtle

/** Coffre des preuves de cette personne (code d'appareil, D-256). Sans WebCrypto ni IndexedDB il n'y a rien à protéger. */
export function vaultFor(userId: string): ProofVault | null {
  if (!cryptoAvailable() || !indexedDbAvailable()) return null
  let v = vaults.get(userId)
  if (!v) { v = createProofVault(userId); vaults.set(userId, v) }
  return v
}

/** Après un déverrouillage : protège les fichiers gardés avant l'existence du coffre. */
export async function protectLegacyProofs(userId: string): Promise<void> {
  const v = vaultFor(userId)
  const raw = rawStores.get(userId)
  if (v && raw && v.state() === 'unlocked') await protectExistingBlobs(raw, v)
}

/** Code oublié : le coffre est vidé, les preuves chiffrées (illisibles) sont supprimées. Rend le nombre de preuves perdues. */
export async function resetVault(userId: string): Promise<number> {
  const v = vaultFor(userId)
  const raw = rawStores.get(userId) ?? createIndexedDbStore(userId)
  if (!v) return 0
  const lost = await purgeEncryptedBlobs(raw, v)
  v.reset()
  window.dispatchEvent(new Event(QUEUE_EVENT))
  return lost
}

/** À la déconnexion ou au changement de compte : la clé quitte la mémoire (la file, elle, reste pour la même personne). */
export function lockAllVaults() {
  for (const v of vaults.values()) v.lock()
}
let memory: ReturnType<typeof createMemoryStore> | null = null

/** File hors-ligne de l'utilisateur connecté (une par utilisateur : on ne mélange jamais deux comptes). */
export function offlineFor(userId: string): OfflineDeliveries {
  let o = cache.get(userId)
  if (!o) {
    memory ??= createMemoryStore()
    const vault = vaultFor(userId)
    let store = memory as ReturnType<typeof createIndexedDbStore>
    if (indexedDbAvailable()) {
      const raw = createIndexedDbStore(userId)
      rawStores.set(userId, raw)
      store = vault ? withEncryptedBlobs(raw, vault) : raw
    }
    o = createOfflineDeliveries({
      store,
      userId,
      deviceId: deviceId(),
      onChange: () => window.dispatchEvent(new Event(QUEUE_EVENT)),
      ensureProofVault: vault
        ? async () => {
            if (vault.state() === 'unlocked') return true
            const ok = await askForVaultCode(vault.state() === 'none' ? 'setup' : 'unlock')
            if (ok) await protectLegacyProofs(userId)
            return ok
          }
        : undefined,
      canReadProofs: vault ? () => vault.state() !== 'locked' : undefined,
    })
    cache.set(userId, o)
  }
  return o
}
