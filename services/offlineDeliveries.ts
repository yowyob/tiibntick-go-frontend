import {
  enqueueStatus,
  enqueueGps,
  flushQueue,
  expireProofs,
  scrubCodes,
  expiringProofs,
  pendingProofCount,
  isTransportError,
  pending,
  isStuck,
  type FlushResult,
  type LocalProof,
  type ProofKind,
  type QueueStore,
} from '@/lib/offlineQueue'
import { setDeliveryStatus, type CoreDelivery, type DeliveryStatus, type StatusUpdateOptions } from '@/services/deliveryLifecycle'
import { translate } from '@/lib/i18n/global'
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
  /** Range une trace GPS faite hors ligne (une opération, rattachée à la livraison en cours). */
  queueGps(deliveryId: string, points: { lat: number; lng: number; atMs: number }[]): Promise<boolean>
  /** Envoie la file au Core (une seule à la fois). */
  flush(): Promise<FlushResult>
  pendingCount(): Promise<number>
  stuckCount(): Promise<number>
  /** Abandonne les opérations bloquées (après avoir averti le livreur). */
  discardStuck(): Promise<number>
  /** Preuves encore en file (avertir avant de se déconnecter). */
  proofCount(): Promise<number>
  /** Preuves qui expirent dans moins de 24 h. */
  expiring(): Promise<{ count: number; hoursLeft: number } | null>
  /** Supprime les fichiers de preuve trop anciens (72 h). */
  expire(): Promise<number>
}

/** La personne a refusé de choisir ou de saisir son code : sans lui, aucune preuve n'est gardée. */
export class ProofVaultDeclinedError extends Error {
  constructor() { super(translate('lib.proofvault.declined')); this.name = 'ProofVaultDeclinedError' }
}

export interface OfflineDeps {
  store: QueueStore
  userId: string
  deviceId: string
  /** Appelé quand la file change (bannière, compteur). */
  onChange?: () => void
  newId?: () => string
  /** Garantit un coffre déverrouillé (propose de choisir ou de saisir le code) ; faux si la personne renonce. */
  ensureProofVault?: () => Promise<boolean>
  /** Vrai quand les fichiers de preuve peuvent être lus pour l'envoi. */
  canReadProofs?: () => boolean
}

async function sendProof(deliveryId: string, p: ProofFile): Promise<void> {
  const fileId = await uploadEvidence(p.blob, p.kind, `${p.kind.toLowerCase()}`)
  await addDeliveryProof(deliveryId, {
    kind: p.kind,
    fileId,
    note: p.note,
    capturedAt: new Date(p.capturedAtMs ?? Date.now()).toISOString(),
  })
}

const proofId = (newId?: () => string) => (newId ?? (() => crypto.randomUUID()))()

export function createOfflineDeliveries(deps: OfflineDeps): OfflineDeliveries {
  const { store, userId, deviceId } = deps
  const uploaded = new Map<string, string>() // blobId → fileId: un envoi repris ne renvoie pas les fichiers déjà partis
  let inFlight: Promise<FlushResult> | null = null
  const changed = () => deps.onChange?.()

  async function stash(proofs: ProofFile[]): Promise<LocalProof[]> {
    // Jamais de preuve en clair sur l'appareil : sans code, on ne la garde pas et on le dit.
    if (proofs.length && deps.ensureProofVault && !(await deps.ensureProofVault())) throw new ProofVaultDeclinedError()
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
      // La clôture (DELIVERED) lit les preuves déjà déposées pour les garder avec la livraison, et le Core la refuse
      // (422 PROOF_REQUIRED) si l'administrateur exige une preuve et qu'il n'y en a pas : elles partent donc AVANT.
      // Les autres étapes (retrait, transit) gardent l'ordre habituel : statut d'abord, preuves ensuite.
      if (status === 'DELIVERED' && proofs.length > 0) {
        for (let i = 0; i < proofs.length; i++) {
          try {
            await sendProof(deliveryId, proofs[i])
          } catch (err) {
            if (!isTransportError(err)) throw err
            // Réseau perdu avant la clôture : tout part par la file, dans l'ordre (preuves puis statut).
            await queueIt(deliveryId, status, opts, proofs.slice(i))
            return { queued: true }
          }
        }
        try {
          return { queued: false, delivery: await setDeliveryStatus(deliveryId, status, opts), proofsPending: 0 }
        } catch (err) {
          if (isTransportError(err)) {
            await queueIt(deliveryId, status, opts, [])
            return { queued: true }
          }
          throw err
        }
      }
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
          await sendProof(deliveryId, proofs[i])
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

    async queueGps(deliveryId, points) {
      const op = await enqueueGps(store, { deliveryId, points, newId: deps.newId })
      if (op) changed()
      return op !== null
    },

    flush() {
      if (inFlight) return inFlight
      inFlight = Promise.all([expireProofs(store), scrubCodes(store)]).then(() => flushQueue(
        {
          store,
          uploadBlob: (blob, proof) => uploadEvidence(blob, proof.kind, proof.kind.toLowerCase()),
          push: (body) => pushSync(userId, deviceId, body),
          canReadProofs: deps.canReadProofs,
        },
        uploaded,
      )).finally(() => {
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

    proofCount: () => pendingProofCount(store),
    expiring: () => expiringProofs(store),
    expire: async () => {
      await scrubCodes(store)
      return expireProofs(store)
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
