import type { QueueStore } from '@/lib/offlineQueue'
import type { ProofVault } from '@/lib/proofVault'

/**
 * File d'envoi dont les fichiers de preuve sont chiffrés par le coffre (D-256). Les opérations (statut, code…) restent
 * en clair : elles ne contiennent aucune photo ni signature, seulement ce que le serveur recevra de toute façon.
 * Écrire une preuve sans coffre déverrouillé échoue (jamais d'écriture en clair) ; lire un fichier d'avant le coffre
 * le rend tel quel.
 */
export function withEncryptedBlobs(inner: QueueStore, vault: ProofVault): QueueStore {
  return {
    ...inner,
    putBlob: async (id, blob) => inner.putBlob(id, await vault.encryptBlob(blob)),
    getBlob: async (id) => {
      const raw = await inner.getBlob(id)
      return raw ? vault.decryptBlob(raw) : undefined
    },
  }
}

/** Chiffre les fichiers gardés avant l'existence du coffre. À appeler quand le coffre vient d'être déverrouillé. */
export async function protectExistingBlobs(inner: QueueStore, vault: ProofVault): Promise<number> {
  let done = 0
  for (const op of await inner.all()) {
    for (const proof of op.payload.proofs ?? []) {
      const raw = await inner.getBlob(proof.blobId)
      if (raw && !(await vault.isEncrypted(raw))) {
        await inner.putBlob(proof.blobId, await vault.encryptBlob(raw))
        done++
      }
    }
  }
  return done
}

/** Code oublié : les fichiers chiffrés sont définitivement illisibles, on les supprime pour ne pas les garder pour rien. */
export async function purgeEncryptedBlobs(inner: QueueStore, vault: ProofVault): Promise<number> {
  let done = 0
  for (const op of await inner.all()) {
    for (const proof of op.payload.proofs ?? []) {
      const raw = await inner.getBlob(proof.blobId)
      if (raw && (await vault.isEncrypted(raw))) {
        await inner.removeBlob(proof.blobId)
        done++
      }
    }
  }
  return done
}
