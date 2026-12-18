import { translate } from '@/lib/i18n/global'
import apiClient from '@/lib/axios'
import type { LocalProof, PushSummary, toPushRequest } from '@/lib/offlineQueue'

/**
 * Transport vers le Core pour le mode hors-ligne et les preuves :
 *   POST /api/v1/sync/push                      file d'actions (X-User-Id = utilisateur du jeton)
 *   POST /api/v1/media/evidence                 envoi d'un fichier de preuve (multipart) → fileId
 *   GET  /api/v1/media/evidence/{id}/signed-url lien temporaire pour afficher un fichier
 *   POST|GET /api/v1/deliveries/{id}/proofs     preuves rattachées à une livraison
 */
export async function pushSync(
  userId: string,
  deviceId: string,
  body: ReturnType<typeof toPushRequest>,
): Promise<PushSummary> {
  const res = await apiClient.post('/api/v1/sync/push', body, {
    headers: { 'X-User-Id': userId, 'X-Device-Id': deviceId },
  })
  const d = res.data ?? {}
  return {
    operationsSubmitted: Number(d.operationsSubmitted ?? 0),
    operationsApplied: Number(d.operationsApplied ?? 0),
    conflictsDetected: Number(d.conflictsDetected ?? 0),
    discarded: Number(d.discarded ?? 0),
    newSyncToken: d.newSyncToken,
  }
}

export async function uploadEvidence(blob: Blob, documentType: string, fileName = 'preuve'): Promise<string> {
  const form = new FormData()
  form.append('file', blob, fileName)
  const res = await apiClient.post('/api/v1/media/evidence', form, { params: { documentType } })
  const id = res.data?.fileId
  if (!id) throw new Error(translate('services.syncservice.le_core_n_a_pas'))
  return String(id)
}

export async function evidenceSignedUrl(fileId: string): Promise<string> {
  const res = await apiClient.get(`/api/v1/media/evidence/${fileId}/signed-url`)
  return String(res.data?.url ?? '')
}

export interface DeliveryProof {
  id: string
  deliveryId: string
  kind: LocalProof['kind']
  fileId: string
  note?: string | null
  capturedAt: string
  uploadedBy: string
}

export async function listDeliveryProofs(deliveryId: string): Promise<DeliveryProof[]> {
  const res = await apiClient.get(`/api/v1/deliveries/${deliveryId}/proofs`)
  return Array.isArray(res.data) ? res.data : []
}

export async function addDeliveryProof(
  deliveryId: string,
  proof: { kind: LocalProof['kind']; fileId: string; note?: string; capturedAt?: string },
): Promise<DeliveryProof> {
  const res = await apiClient.post(`/api/v1/deliveries/${deliveryId}/proofs`, proof)
  return res.data
}
