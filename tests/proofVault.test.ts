import { describe, expect, it } from 'vitest'
import { createProofVault, VaultLockedError, VaultSetupRequiredError, type VaultStorage } from '@/lib/proofVault'
import { protectExistingBlobs, purgeEncryptedBlobs, withEncryptedBlobs } from '@/lib/encryptedStore'
import { createMemoryStore, enqueueStatus, expireProofs, expiringProofs, flushQueue, pendingProofCount, PROOF_TTL_MS, type FlushDeps } from '@/lib/offlineQueue'

const memoryStorage = (): VaultStorage & { dump(): string } => {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), dump: () => JSON.stringify([...m]) }
}
// Peu d'itérations en test : la dérivation réelle (600 000) est volontairement lente.
const vaultOf = (storage = memoryStorage()) => ({ storage, vault: createProofVault('U1', storage, globalThis.crypto.subtle, 1000) })
const photo = () => new Blob(['jpeg-secret-bytes'], { type: 'image/jpeg' })
const text = async (b: Blob) => new TextDecoder().decode(await b.arrayBuffer())

describe('coffre des preuves', () => {
  it('trois états : aucun code, verrouillé, déverrouillé', async () => {
    const { vault } = vaultOf()
    expect(vault.state()).toBe('none')
    await vault.setup('4821')
    expect(vault.state()).toBe('unlocked')
    vault.lock()
    expect(vault.state()).toBe('locked')
    expect(await vault.unlock('4821')).toBe(true)
    expect(vault.state()).toBe('unlocked')
  })

  it('refuse un mauvais code et un code mal formé, et reste verrouillé', async () => {
    const { vault } = vaultOf()
    await vault.setup('4821')
    vault.lock()
    expect(await vault.unlock('0000')).toBe(false)
    expect(await vault.unlock('12')).toBe(false)
    expect(await vault.unlock('abcd')).toBe(false)
    expect(vault.state()).toBe('locked')
    await expect(vault.setup('12')).rejects.toThrow()
  })

  it("n'écrit ni le code ni la clé : seulement le sel et une vérification", async () => {
    const { vault, storage } = vaultOf()
    await vault.setup('4821')
    const dump = storage.dump()
    expect(dump).not.toContain('4821')
    expect(Object.keys(JSON.parse(JSON.parse(dump)[0][1])).sort()).toEqual(['check', 'salt', 'v'])
  })

  it('chiffre une preuve (illisible sans code) et la rend à l\'identique avec le bon code, type compris', async () => {
    const { vault } = vaultOf()
    await vault.setup('4821')
    const sealed = await vault.encryptBlob(photo())
    expect(sealed.type).toBe('application/octet-stream')
    expect(await text(sealed)).not.toContain('jpeg-secret-bytes')
    expect(await vault.isEncrypted(sealed)).toBe(true)
    const back = await vault.decryptBlob(sealed)
    expect(back.type).toBe('image/jpeg')
    expect(await text(back)).toBe('jpeg-secret-bytes')
  })

  it('un autre code ne lit rien ; verrouillé, lire ou écrire échoue sans rien produire en clair', async () => {
    const a = vaultOf()
    await a.vault.setup('4821')
    const sealed = await a.vault.encryptBlob(photo())
    a.vault.lock()
    await expect(a.vault.decryptBlob(sealed)).rejects.toBeInstanceOf(VaultLockedError)
    await expect(a.vault.encryptBlob(photo())).rejects.toBeInstanceOf(VaultLockedError)
    // même fichier, autre coffre (autre sel, autre code) : l'authentification AES-GCM échoue
    const b = vaultOf()
    await b.vault.setup('9999')
    await expect(b.vault.decryptBlob(sealed)).rejects.toBeDefined()
    // pas de code du tout : écrire demande d'abord d'en choisir un
    await expect(vaultOf().vault.encryptBlob(photo())).rejects.toBeInstanceOf(VaultSetupRequiredError)
  })

  it('un fichier gardé avant le coffre reste lisible tel quel', async () => {
    const { vault } = vaultOf()
    const legacy = photo()
    expect(await vault.isEncrypted(legacy)).toBe(false)
    expect(await text(await vault.decryptBlob(legacy))).toBe('jpeg-secret-bytes')
  })

  it("code oublié : reset supprime le code ; les anciennes preuves ne se lisent plus avec un nouveau code", async () => {
    const { vault } = vaultOf()
    await vault.setup('4821')
    const sealed = await vault.encryptBlob(photo())
    vault.reset()
    expect(vault.state()).toBe('none')
    await vault.setup('1111')
    await expect(vault.decryptBlob(sealed)).rejects.toBeDefined()
  })
})

describe('file chiffrée', () => {
  it("les fichiers sont chiffrés dans la base, les opérations restent lisibles, et tout se relit en clair", async () => {
    const raw = createMemoryStore()
    const { vault } = vaultOf()
    await vault.setup('4821')
    const store = withEncryptedBlobs(raw, vault)
    await store.putBlob('b1', photo())
    expect(await text((await raw.getBlob('b1'))!)).not.toContain('jpeg-secret-bytes')
    expect(await text((await store.getBlob('b1'))!)).toBe('jpeg-secret-bytes')
    expect(await store.getBlob('absent')).toBeUndefined()
  })

  it('sans coffre déverrouillé, rien n’est écrit', async () => {
    const raw = createMemoryStore()
    const { vault } = vaultOf()
    const store = withEncryptedBlobs(raw, vault)
    await expect(store.putBlob('b1', photo())).rejects.toBeInstanceOf(VaultSetupRequiredError)
    expect(await raw.getBlob('b1')).toBeUndefined()
  })

  it('protège les fichiers d’avant le coffre, puis purge les fichiers chiffrés si le code est perdu', async () => {
    const raw = createMemoryStore()
    await raw.putBlob('old', photo())
    await enqueueStatus(raw, { deliveryId: 'D1', status: 'DELIVERED', proofs: [{ kind: 'DELIVERY_PHOTO', blobId: 'old', capturedAtMs: Date.now() }] })
    const { vault } = vaultOf()
    await vault.setup('4821')
    expect(await protectExistingBlobs(raw, vault)).toBe(1)
    expect(await text((await raw.getBlob('old'))!)).not.toContain('jpeg-secret-bytes')
    expect(await protectExistingBlobs(raw, vault)).toBe(0) // déjà protégé : idempotent
    expect(await purgeEncryptedBlobs(raw, vault)).toBe(1)
    expect(await raw.getBlob('old')).toBeUndefined()
    expect(await pendingProofCount(raw)).toBe(1) // l'opération, elle, reste en file
  })
})

describe('72 heures et envoi', () => {
  const NOW = 1_800_000_000_000
  const H = 3_600_000
  async function withProof(raw = createMemoryStore(), ageH: number, blobId = 'b1') {
    await raw.putBlob(blobId, photo())
    await enqueueStatus(raw, { deliveryId: 'D1', status: 'DELIVERED', proofs: [{ kind: 'DELIVERY_PHOTO', blobId, capturedAtMs: NOW - ageH * H }] })
    return raw
  }

  it('supprime les fichiers de plus de 72 h, garde l’opération, laisse les autres', async () => {
    const raw = await withProof(undefined, 73, 'old')
    await withProof(raw, 10, 'fresh')
    expect(await expireProofs(raw, NOW)).toBe(1)
    expect(await raw.getBlob('old')).toBeUndefined()
    expect(await raw.getBlob('fresh')).toBeDefined()
    expect((await raw.all()).length).toBe(2)
    expect(PROOF_TTL_MS).toBe(72 * H)
  })

  it('prévient quand il reste moins de 24 h, pas avant', async () => {
    const raw = await withProof(undefined, 40) // 32 h restantes
    expect(await expiringProofs(raw, NOW)).toBeNull()
    await withProof(raw, 60, 'soon') // 12 h restantes
    expect(await expiringProofs(raw, NOW)).toEqual({ count: 1, hoursLeft: 12 })
  })

  it("coffre verrouillé : seules les opérations d'avant la première preuve partent, dans l'ordre ; tout verrouillé = rien ne part", async () => {
    const raw = createMemoryStore()
    await enqueueStatus(raw, { deliveryId: 'D1', status: 'PICKED_UP' })
    await withProof(raw, 1)
    await enqueueStatus(raw, { deliveryId: 'D1', status: 'FAILED' })
    const sent: string[][] = []
    const deps: FlushDeps = {
      store: raw,
      uploadBlob: async () => 'file-1',
      push: async (body) => { sent.push(body.operations.map((o) => o.id)); return { operationsSubmitted: body.operations.length, operationsApplied: body.operations.length, conflictsDetected: 0, discarded: 0 } },
      canReadProofs: () => false,
    }
    const r = await flushQueue(deps)
    expect(r).toMatchObject({ status: 'synced', sent: 1 })
    expect(sent[0]).toHaveLength(1)
    expect((await raw.all()).length).toBe(2) // l'opération avec preuve et la suivante attendent
    expect(await flushQueue(deps)).toEqual({ status: 'locked', remaining: 2 })
    expect(sent).toHaveLength(1)
    // déverrouillé : tout part
    expect(await flushQueue({ ...deps, canReadProofs: () => true })).toMatchObject({ status: 'synced', sent: 2 })
  })
})
