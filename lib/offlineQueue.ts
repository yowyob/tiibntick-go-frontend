import { translate } from '@/lib/i18n/global'
import { errorCodeOf } from '@/lib/parcelCodes'
/**
 * File d'actions hors-ligne du livreur (statuts de livraison + preuves photo/signature).
 *
 * Principe : quand le réseau manque, l'action est rangée localement (IndexedDB) avec un identifiant stable ;
 * dès que le réseau revient, la file est envoyée au Core (`POST /api/v1/sync/push`) dans l'ordre. Le Core
 * rejoue chaque étape avec les mêmes règles qu'en ligne (code OTP, machine à états, appartenance) et ignore
 * une opération déjà appliquée : renvoyer la file après une réponse perdue est donc sans danger.
 *
 * Ce module est pur (pas de réseau ni de DOM) : le stockage et le transport sont injectés.
 */

export type OfflineOpType = 'MISSION_STATUS_UPDATE' | 'DELIVERY_CONFIRMATION' | 'HUB_DEPOSIT' | 'GPS_UPDATE'
export type ProofKind = 'PICKUP_PHOTO' | 'DELIVERY_PHOTO' | 'SIGNATURE' | 'OTHER'

/** Preuve capturée sur l'appareil : le fichier attend dans `blobs` jusqu'à son envoi. */
export interface LocalProof {
  kind: ProofKind
  /** Clé du fichier dans le stockage local. */
  blobId: string
  capturedAtMs: number
  note?: string
}

export interface QueuedOp {
  id: string
  type: OfflineOpType
  aggregateType: 'DELIVERY'
  aggregateId: string
  /** Champs de `PATCH /deliveries/{id}/status` + preuves locales. */
  payload: {
    status?: string
    /** Trace GPS d'une opération `GPS_UPDATE`. */
    points?: { lat: number; lng: number; atMs: number }[]
    confirmationCode?: string
    reason?: string
    relayPointId?: string
    clientId?: string
    proofs?: LocalProof[]
  }
  localTimestampMs: number
  sequenceNumber: number
  attempts: number
  lastError?: string
}

/** Après ce nombre d'échecs de transmission, l'opération n'est plus renvoyée automatiquement. */
export const MAX_ATTEMPTS = 5

export interface QueueStore {
  all(): Promise<QueuedOp[]>
  put(op: QueuedOp): Promise<void>
  remove(ids: string[]): Promise<void>
  putBlob(id: string, blob: Blob): Promise<void>
  getBlob(id: string): Promise<Blob | undefined>
  removeBlob(id: string): Promise<void>
}

export function createMemoryStore(): QueueStore {
  const ops = new Map<string, QueuedOp>()
  const blobs = new Map<string, Blob>()
  return {
    all: async () => [...ops.values()].map((o) => structuredClone(o)),
    put: async (op) => void ops.set(op.id, structuredClone(op)),
    remove: async (ids) => void ids.forEach((i) => ops.delete(i)),
    putBlob: async (id, blob) => void blobs.set(id, blob),
    getBlob: async (id) => blobs.get(id),
    removeBlob: async (id) => void blobs.delete(id),
  }
}

/** Opérations en attente, dans l'ordre de la file. */
export async function pending(store: QueueStore): Promise<QueuedOp[]> {
  return (await store.all()).sort((a, b) => a.sequenceNumber - b.sequenceNumber)
}

export const isStuck = (op: QueuedOp) => op.attempts >= MAX_ATTEMPTS

/** Une preuve non envoyée ne reste pas plus longtemps sur l'appareil (D-256) ; on prévient quand il reste moins de 24 h. */
export const PROOF_TTL_MS = 72 * 3_600_000
export const PROOF_WARN_MS = 24 * 3_600_000

/**
 * Supprime les fichiers des preuves capturées il y a plus de `ttl`. L'opération reste dans la file : à l'envoi, le fichier
 * introuvable est signalé (« preuve perdue sur l'appareil ») et le reste part normalement, le serveur restant la référence.
 * Rend le nombre de preuves au-delà du délai (les mêmes sont recomptées à chaque appel tant que l'opération attend).
 */
export async function expireProofs(store: QueueStore, now: number = Date.now(), ttl: number = PROOF_TTL_MS): Promise<number> {
  let removed = 0
  for (const op of await store.all()) {
    for (const proof of op.payload.proofs ?? []) {
      if (now - proof.capturedAtMs > ttl) {
        await store.removeBlob(proof.blobId) // sans effet si déjà supprimé : l'appel est répétable
        removed++
      }
    }
  }
  return removed
}

/**
 * Retire des opérations en file le code de remise (6 chiffres tapé par le livreur) qui n'a plus d'utilité : opération
 * abandonnée (trop d'échecs d'envoi) ou en attente depuis plus de `ttl` (72 h, comme les preuves). Un code envoyé ou refusé
 * disparaît déjà avec son opération ; ceci ne ferme que les cas où elle reste sur l'appareil. L'opération n'est pas retirée :
 * si elle part quand même, le Core la refusera faute de code, ce qui se lira dans le compte rendu de l'envoi.
 * Rend le nombre de codes effacés (répétable).
 */
export async function scrubCodes(store: QueueStore, now: number = Date.now(), ttl: number = PROOF_TTL_MS): Promise<number> {
  let scrubbed = 0
  for (const op of await store.all()) {
    if (!op.payload.confirmationCode) continue
    if (!isStuck(op) && now - op.localTimestampMs <= ttl) continue
    const { confirmationCode: _gone, ...payload } = op.payload
    await store.put({ ...op, payload, lastError: op.lastError ?? translate('lib.offlinequeue.code_erased') })
    scrubbed++
  }
  return scrubbed
}

/** Preuves qui vont expirer dans moins de `warn` : nombre et temps restant de la plus pressée. */
export async function expiringProofs(store: QueueStore, now: number = Date.now(), ttl: number = PROOF_TTL_MS, warn: number = PROOF_WARN_MS): Promise<{ count: number; hoursLeft: number } | null> {
  let count = 0
  let soonest = Infinity
  for (const op of await store.all()) {
    for (const proof of op.payload.proofs ?? []) {
      const left = proof.capturedAtMs + ttl - now
      if (left > 0 && left <= warn) { count++; soonest = Math.min(soonest, left) }
    }
  }
  return count ? { count, hoursLeft: Math.max(1, Math.ceil(soonest / 3_600_000)) } : null
}

/** Nombre de preuves encore en file (pour avertir avant une déconnexion). */
export async function pendingProofCount(store: QueueStore): Promise<number> {
  return (await store.all()).reduce((n, op) => n + (op.payload.proofs?.length ?? 0), 0)
}

export interface EnqueueInput {
  deliveryId: string
  status: string
  confirmationCode?: string
  reason?: string
  relayPointId?: string
  clientId?: string
  /** Fichiers déjà rangés dans le stockage local. */
  proofs?: LocalProof[]
  now?: number
  newId?: () => string
}

const newUuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })

/** Type d'opération Core pour un statut visé. */
export function opTypeFor(status: string, relayPointId?: string): OfflineOpType {
  if (relayPointId) return 'HUB_DEPOSIT'
  return status === 'DELIVERED' ? 'DELIVERY_CONFIRMATION' : 'MISSION_STATUS_UPDATE'
}

export async function enqueueStatus(store: QueueStore, input: EnqueueInput): Promise<QueuedOp> {
  const existing = await store.all()
  const next = existing.reduce((m, o) => Math.max(m, o.sequenceNumber), 0) + 1
  const op: QueuedOp = {
    id: (input.newId ?? newUuid)(),
    type: opTypeFor(input.status, input.relayPointId),
    aggregateType: 'DELIVERY',
    aggregateId: input.deliveryId,
    payload: {
      status: input.status,
      confirmationCode: input.confirmationCode || undefined,
      reason: input.reason || undefined,
      relayPointId: input.relayPointId || undefined,
      clientId: input.clientId || undefined,
      proofs: input.proofs && input.proofs.length ? input.proofs : undefined,
    },
    localTimestampMs: input.now ?? Date.now(),
    sequenceNumber: next,
    attempts: 0,
  }
  await store.put(op)
  return op
}

/** Trace GPS gardée pendant une coupure : une seule opération `GPS_UPDATE` rattachée à la livraison en cours. */
export async function enqueueGps(store: QueueStore, input: { deliveryId: string; points: { lat: number; lng: number; atMs: number }[]; now?: number; newId?: () => string }): Promise<QueuedOp | null> {
  if (!input.points.length) return null
  const existing = await store.all()
  const next = existing.reduce((m, o) => Math.max(m, o.sequenceNumber), 0) + 1
  const op: QueuedOp = {
    id: (input.newId ?? newUuid)(),
    type: 'GPS_UPDATE',
    aggregateType: 'DELIVERY',
    aggregateId: input.deliveryId,
    payload: { points: input.points },
    localTimestampMs: input.now ?? Date.now(),
    sequenceNumber: next,
    attempts: 0,
  }
  await store.put(op)
  return op
}

/** Corps de `POST /api/v1/sync/push` : la charge utile voyage en chaîne JSON (contrat du Core). */
export function toPushRequest(ops: QueuedOp[], resolvedProofs: Map<string, string>, lastSyncToken?: string) {
  return {
    lastSyncToken,
    operations: ops.map((o) => ({
      id: o.id,
      type: o.type,
      aggregateType: o.aggregateType,
      aggregateId: o.aggregateId,
      payload: JSON.stringify({
        ...o.payload,
        proofs: o.payload.proofs?.map((p) => ({
          kind: p.kind,
          fileId: resolvedProofs.get(p.blobId),
          note: p.note,
          capturedAt: p.capturedAtMs,
        })),
      }),
      localTimestampMs: o.localTimestampMs,
      sequenceNumber: o.sequenceNumber,
    })),
  }
}

export interface PushSummary {
  operationsSubmitted: number
  operationsApplied: number
  conflictsDetected: number
  discarded: number
  newSyncToken?: string
}

/** Panne de transport (hors-ligne, délai, serveur injoignable) : on garde la file et on réessaiera. */
export function isTransportError(err: any): boolean {
  if (!err) return false
  const status = err?.response?.status
  if (status === undefined) return true // pas de réponse du tout
  // Trop de codes de remise faux : le Core a répondu et décidé. Ce n'est pas une panne, rien ne se range en file pour être rejoué.
  if (status === 429 && errorCodeOf(err) === 'HANDOVER_CODE_BLOCKED') return false
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504
}

export interface FlushDeps {
  store: QueueStore
  /** Envoie les fichiers au stockage de preuves et rend l'identifiant de fichier. */
  uploadBlob: (blob: Blob, proof: LocalProof) => Promise<string>
  push: (body: ReturnType<typeof toPushRequest>) => Promise<PushSummary>
  /** Faux tant que le coffre est verrouillé : les opérations qui portent des preuves attendent, dans l'ordre. */
  canReadProofs?: () => boolean
}

export type FlushResult =
  | { status: 'idle' }
  | { status: 'offline'; remaining: number }
  | { status: 'locked'; remaining: number }
  | { status: 'rejected'; remaining: number; error: string }
  | { status: 'synced'; sent: number; applied: number; refused: number; conflicts: number; lostProofs: number }

/**
 * Envoie la file. Les fichiers partent d'abord (leur identifiant est mis en cache pour qu'une nouvelle
 * tentative ne les renvoie pas) ; toute panne de transport arrête l'envoi sans rien perdre.
 */
export async function flushQueue(deps: FlushDeps, uploaded: Map<string, string> = new Map()): Promise<FlushResult> {
  let queue = (await pending(deps.store)).filter((o) => !isStuck(o))
  if (queue.length === 0) return { status: 'idle' }

  // Coffre verrouillé : on n'envoie que ce qui précède la première opération portant des preuves (l'ordre des étapes compte).
  if (deps.canReadProofs && !deps.canReadProofs()) {
    const firstBlocked = queue.findIndex((o) => (o.payload.proofs?.length ?? 0) > 0 && o.payload.proofs!.some((p) => !uploaded.has(p.blobId)))
    if (firstBlocked === 0) return { status: 'locked', remaining: queue.length }
    if (firstBlocked > 0) queue = queue.slice(0, firstBlocked)
  }

  let lostProofs = 0
  try {
    // Un fichier qui n'existe plus (stockage purgé) ne doit pas bloquer le statut de livraison : on retire
    // cette preuve de l'opération, on le signale, et le reste part normalement.
    const cleaned: typeof queue = []
    for (const op of queue) {
      const kept: LocalProof[] = []
      for (const proof of op.payload.proofs ?? []) {
        if (uploaded.has(proof.blobId)) { kept.push(proof); continue }
        const blob = await deps.store.getBlob(proof.blobId)
        if (!blob) { lostProofs++; continue }
        uploaded.set(proof.blobId, await deps.uploadBlob(blob, proof))
        kept.push(proof)
      }
      const lost = (op.payload.proofs?.length ?? 0) - kept.length
      if (lost > 0) {
        const fixed = { ...op, payload: { ...op.payload, proofs: kept.length ? kept : undefined }, lastError: `${lost} preuve(s) locale(s) introuvable(s)` }
        await deps.store.put(fixed)
        cleaned.push(fixed)
      } else {
        cleaned.push(op)
      }
    }
    queue = cleaned

    const summary = await deps.push(toPushRequest(queue, uploaded))
    await deps.store.remove(queue.map((o) => o.id))
    for (const op of queue) for (const p of op.payload.proofs ?? []) await deps.store.removeBlob(p.blobId)
    return {
      status: 'synced',
      sent: queue.length,
      applied: summary.operationsApplied,
      refused: summary.discarded,
      conflicts: summary.conflictsDetected,
      lostProofs,
    }
  } catch (err: any) {
    if (isTransportError(err)) return { status: 'offline', remaining: queue.length }
    // Refus de toute la requête (403, 400...) : on compte l'échec pour ne pas boucler indéfiniment.
    const message = err?.response?.data?.message || err?.message || translate('lib.offlinequeue.refus_du_core')
    for (const op of queue) await deps.store.put({ ...op, attempts: op.attempts + 1, lastError: message })
    return { status: 'rejected', remaining: queue.length, error: message }
  }
}

/** Libellé court pour la bannière : « 2 actions en attente d'envoi ». */
export function pendingLabel(count: number): string {
  if (count <= 0) return ''
  return translate(count > 1 ? 'lib.offlinequeue.pending_other' : 'lib.offlinequeue.pending_one', { count })
}

/** Résumé lisible d'un envoi terminé, pour un toast. */
export function summaryMessage(r: Extract<FlushResult, { status: 'synced' }>): { title: string; description: string; variant?: 'destructive' } {
  if (r.refused > 0 || r.conflicts > 0 || r.lostProofs > 0) {
    return {
      title: translate('lib.offlinequeue.synchronisation_terminee_avec_des_refus'),
      description: `${translate('lib.offlinequeue.summary', { applied: r.applied, sent: r.sent, refused: r.refused })}${r.conflicts ? `, ${translate('lib.offlinequeue.conflicts', { count: r.conflicts })}` : ''}${r.lostProofs ? `, ${translate('lib.offlinequeue.lost_proofs', { count: r.lostProofs })}` : ''}. ${translate('lib.offlinequeue.check_deliveries')}`,
      variant: 'destructive',
    }
  }
  return { title: translate('lib.offlinequeue.actions_synchronisees'), description: translate('lib.offlinequeue.action_s_appliquee_s', { applied: r.applied }) }
}
