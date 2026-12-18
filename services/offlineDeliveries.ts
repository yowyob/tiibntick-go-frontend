import {
  enqueueStatus,
  flushQueue,
  isTransportError,
  pending,
  isStuck,
  type FlushResult,
  type LocalProof,
  type ProofKind,
  type QueueStore,
} from '@/lib/offlineQueue'
import { setDeliveryStatus, type CoreDelivery, type DeliveryStatus, type StatusUpdateOptions } from '@/services/deliveryLifecycle'
import { addDeliveryProof, pushSync, uploadEvidence } from '@/services/syncService'

/** Fichier de preuve choisi par le livreur (photo ou signature) avant envoi. */
export interface ProofFile {
  kind: ProofKind
  blob: Blob
  note?: string
  capturedAtMs?: number
}

export type SubmitResult =
  | { queued: false; delivery: CoreDelivery; proofsPending: number }
  | { queued: true }

export interface OfflineDeliveries {
  /** Fait avancer la livraison en ligne ; hors-ligne, range l'action dans la file locale. */
  submit(deliveryId: string, status: DeliveryStatus, opts?: StatusUpdateOptions, proofs?: ProofFile[]): Promise<SubmitResult>
  /** Envoie la file au Core (une seule à la fois). */
  flush(): Promise<FlushResult>
  pendingCount(): Promise<number>
  stuckCount(): Promise<number>
  /** Abandonne les opérations bloquées (après avoir averti le livreur). */
  discardStuck(): Promise<number>
}

export interface OfflineDeps {
  store: QueueStore
  userId: string
  deviceId: string
  /** Appelé quand la file change (bannière, compteur). */
  onChange?: () => void
  newId?: () => string
}

const proofId = (newId?: () => string) => (newId ?? (() => crypto.randomUUID()))()

export function createOfflineDeliveries(deps: OfflineDeps): OfflineDeliveries {
  const { store, userId, deviceId } = deps
  const uploaded = new Map<string, string>() // blobId → fileId: un envoi repris ne renvoie pas les fichiers déjà partis
  let inFlight: Promise<FlushResult> | null = null
  const changed = () => deps.onChange?.()

  async function stash(proofs: ProofFile[]): Promise<LocalProof[]> {
    const out: LocalProof[] = []
    for (const p of proofs) {
      const blobId = proofId(deps.newId)
      await store.putBlob(blobId, p.blob)
      out.push({ kind: p.kind, blobId, capturedAtMs: p.capturedAtMs ?? Date.now(), note: p.note })
    }
    return out
  }

  async function queueIt(deliveryId: string, status: DeliveryStatus, opts: StatusUpdateOptions, proofs: ProofFile[]) {
    const local = await stash(proofs)
    await enqueueStatus(store, {
      deliveryId,
      status,
      confirmationCode: opts.confirmationCode,
      reason: opts.reason,
      relayPointId: opts.relayPointId,
      clientId: opts.clientId,
      proofs: local,
      newId: deps.newId,
    })
    changed()
  }

  return {
    async submit(deliveryId, status, opts = {}, proofs = []) {
      let delivery: CoreDelivery
      try {
        delivery = await setDeliveryStatus(deliveryId, status, opts)
      } catch (err) {
        if (isTransportError(err)) {
          await queueIt(deliveryId, status, opts, proofs)
          return { queued: true }
        }
        throw err // refus du Core (code invalide, transition interdite) : à montrer tout de suite
      }
      // Le statut est passé : les preuves suivent. Si le réseau lâche maintenant, elles partent par la file.
      let leftover: ProofFile[] = []
      for (let i = 0; i < proofs.length; i++) {
        try {
          const p = proofs[i]
          const fileId = await uploadEvidence(p.blob, p.kind, `${p.kind.toLowerCase()}`)
          await addDeliveryProof(deliveryId, {
            kind: p.kind,
            fileId,
            note: p.note,
            capturedAt: new Date(p.capturedAtMs ?? Date.now()).toISOString(),
          })
        } catch (err) {
          if (!isTransportError(err)) throw err
          leftover = proofs.slice(i)
          break
        }
      }
      if (leftover.length) {
        // Même statut + preuves restantes : le Core absorbe l'étape déjà franchie et ne garde que les preuves.
        await queueIt(deliveryId, status, { ...opts, confirmationCode: undefined }, leftover)
      }
      return { queued: false, delivery, proofsPending: leftover.length }
    },

    flush() {
      if (inFlight) return inFlight
      inFlight = flushQueue(
        {
          store,
          uploadBlob: (blob, proof) => uploadEvidence(blob, proof.kind, proof.kind.toLowerCase()),
          push: (body) => pushSync(userId, deviceId, body),
        },
        uploaded,
      ).finally(() => {
        inFlight = null
        changed()
      })
      return inFlight
    },

    async pendingCount() {
      return (await pending(store)).length
    },

    async stuckCount() {
      return (await pending(store)).filter(isStuck).length
    },

    async discardStuck() {
      const stuck = (await pending(store)).filter(isStuck)
      await store.remove(stuck.map((o) => o.id))
      for (const op of stuck) for (const p of op.payload.proofs ?? []) await store.removeBlob(p.blobId)
      changed()
      return stuck.length
    },
  }
}
