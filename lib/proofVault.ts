/**
 * Coffre des preuves hors ligne (D-256) : photos et signatures de livraison en attente d'envoi sont chiffrées (AES-GCM)
 * avec une clé dérivée (PBKDF2) d'un code d'appareil que le livreur choisit. Le code et la clé ne sont JAMAIS écrits :
 * on ne garde que le sel et une « vérification » (un texte connu chiffré) qui sert à reconnaître un bon code. La clé ne
 * vit qu'en mémoire : après un redémarrage de l'application, le code est redemandé.
 *
 * Limite assumée : un code de 4 à 6 chiffres arrête la copie brute des fichiers de l'appareil et la lecture à la volée,
 * pas un attaquant qui dispose des fichiers et du temps pour essayer les 10^6 codes (d'où le coût élevé de la dérivation).
 */

export type VaultState = 'none' | 'locked' | 'unlocked'

/** Aucun code n'a encore été choisi sur cet appareil pour cette personne. */
export class VaultSetupRequiredError extends Error {
  constructor() { super('proof vault: no code chosen yet'); this.name = 'VaultSetupRequiredError' }
}
/** Un code existe mais il n'a pas été saisi depuis le démarrage de l'application. */
export class VaultLockedError extends Error {
  constructor() { super('proof vault: locked'); this.name = 'VaultLockedError' }
}

export const CODE_PATTERN = /^\d{4,6}$/
export const PBKDF2_ITERATIONS = 600_000
/** Début de tout fichier chiffré : permet de reconnaître (et laisser passer) un fichier gardé avant l'existence du coffre. */
const MAGIC = new TextEncoder().encode('TNTV1')
const CHECK_TEXT = 'tnt-vault-ok'

interface Stored { v: 1; salt: string; check: string }

export interface VaultStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
const startsWith = (data: Uint8Array, prefix: Uint8Array) => prefix.every((b, i) => data[i] === b)

export interface ProofVault {
  state(): VaultState
  /** Choisit le code (première fois) et déverrouille. */
  setup(code: string): Promise<void>
  /** Faux si le code n'est pas le bon. */
  unlock(code: string): Promise<boolean>
  /** Oublie la clé en mémoire (déconnexion, fermeture) ; le code reste à saisir. */
  lock(): void
  /** Code oublié : supprime le code ; les preuves déjà chiffrées deviennent illisibles (à purger par l'appelant). */
  reset(): void
  encryptBlob(blob: Blob): Promise<Blob>
  decryptBlob(blob: Blob): Promise<Blob>
  /** Vrai si ce contenu a été chiffré par le coffre (faux : fichier d'avant, à laisser tel quel ou à protéger). */
  isEncrypted(blob: Blob): Promise<boolean>
}

export function createProofVault(
  userId: string,
  storage: VaultStorage = localStorage,
  subtle: SubtleCrypto = globalThis.crypto.subtle,
  iterations: number = PBKDF2_ITERATIONS,
): ProofVault {
  const storageKey = `tnt.vault.${userId}`
  let key: CryptoKey | null = null

  const read = (): Stored | null => {
    try { return JSON.parse(storage.getItem(storageKey) ?? 'null') as Stored | null } catch { return null }
  }

  async function derive(code: string, salt: Uint8Array): Promise<CryptoKey> {
    const material = await subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey'])
    return subtle.deriveKey(
      { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false, // non exportable
      ['encrypt', 'decrypt'],
    )
  }

  async function seal(k: CryptoKey, plain: Uint8Array): Promise<Uint8Array> {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
    const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, k, plain as BufferSource))
    return concat(iv, ct)
  }
  async function open(k: CryptoKey, sealed: Uint8Array): Promise<Uint8Array> {
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: sealed.slice(0, 12) }, k, sealed.slice(12) as BufferSource))
  }

  return {
    state() {
      if (key) return 'unlocked'
      return read() ? 'locked' : 'none'
    },

    async setup(code) {
      if (!CODE_PATTERN.test(code)) throw new Error('proof vault: the code must be 4 to 6 digits')
      const salt = globalThis.crypto.getRandomValues(new Uint8Array(16))
      const k = await derive(code, salt)
      const check = await seal(k, new TextEncoder().encode(CHECK_TEXT))
      storage.setItem(storageKey, JSON.stringify({ v: 1, salt: b64(salt), check: b64(check) } satisfies Stored))
      key = k
    },

    async unlock(code) {
      const stored = read()
      if (!stored || !CODE_PATTERN.test(code)) return false
      try {
        const k = await derive(code, unb64(stored.salt))
        const text = new TextDecoder().decode(await open(k, unb64(stored.check)))
        if (text !== CHECK_TEXT) return false
        key = k
        return true
      } catch {
        return false // AES-GCM refuse un mauvais code
      }
    },

    lock() { key = null },

    reset() {
      key = null
      storage.removeItem(storageKey)
    },

    async isEncrypted(blob) {
      const head = new Uint8Array(await blob.slice(0, MAGIC.length).arrayBuffer())
      return startsWith(head, MAGIC)
    },

    async encryptBlob(blob) {
      if (!key) throw read() ? new VaultLockedError() : new VaultSetupRequiredError()
      const type = new TextEncoder().encode(blob.type || '')
      const typeLen = new Uint8Array([type.length >> 8, type.length & 0xff])
      const plain = concat(typeLen, type, new Uint8Array(await blob.arrayBuffer()))
      return new Blob([concat(MAGIC, await seal(key, plain)) as BufferSource], { type: 'application/octet-stream' })
    },

    async decryptBlob(blob) {
      const all = new Uint8Array(await blob.arrayBuffer())
      if (!startsWith(all, MAGIC)) return blob // fichier gardé avant le coffre : lisible tel quel
      if (!key) throw read() ? new VaultLockedError() : new VaultSetupRequiredError()
      const plain = await open(key, all.slice(MAGIC.length))
      const typeLen = (plain[0] << 8) | plain[1]
      const type = new TextDecoder().decode(plain.slice(2, 2 + typeLen))
      return new Blob([plain.slice(2 + typeLen) as BufferSource], { type })
    },
  }
}
