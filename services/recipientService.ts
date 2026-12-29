import apiClient from '@/lib/axios'
import { normalizeAccountSearch, type AccountSearchResult } from '@/lib/recipient'
import { normalizeRecipientChanges, type PlaceChangePhase, type RecipientChangeLine } from '@/lib/placeChange'

/**
 * Le destinataire d'un besoin de livraison Go (Core, module Go) :
 *   GET   /api/v1/parcel-recipients/search?email= | ?phone=         retrouver un compte (correspondance exacte, nom abrégé seulement)
 *   GET   /api/delivery-needs/{needId}/recipient-change/quote       prix du changement maintenant (gratuit avant la collecte)
 *   PATCH /api/delivery-needs/{needId}/recipient                    changer le destinataire (+ `acceptSupplement` après la collecte)
 *   GET   /api/delivery-needs/{needId}/recipient-changes            journal immuable
 *   POST  /api/v1/parcel-codes/{id}/resend-delivery                 le propriétaire fait renvoyer le code à son destinataire
 */
const needBase = (needId: string) => `/api/delivery-needs/${needId}`
const NO_STORE = { headers: { 'Cache-Control': 'no-store' } }

export async function searchRecipientAccount(query: { email?: string; phone?: string }): Promise<AccountSearchResult> {
  const res = await apiClient.get('/api/v1/parcel-recipients/search', { params: query, ...NO_STORE })
  return normalizeAccountSearch(res.data)
}

export interface RecipientChangeQuote {
  phase: PlaceChangePhase | null
  feeAmount: number
  feeCurrency: string
  supplementRequired: boolean
}

export async function getRecipientChangeQuote(needId: string): Promise<RecipientChangeQuote> {
  const res = await apiClient.get(`${needBase(needId)}/recipient-change/quote`, NO_STORE)
  const d = res.data ?? {}
  const amount = Number(d.feeAmount)
  return {
    phase: d.phase === 'BEFORE_PICKUP' || d.phase === 'AFTER_PICKUP' ? d.phase : null,
    feeAmount: Number.isFinite(amount) ? amount : 0,
    feeCurrency: typeof d.feeCurrency === 'string' && d.feeCurrency ? d.feeCurrency : 'XAF',
    supplementRequired: d.supplementRequired === true,
  }
}

export interface RecipientChangeResult {
  changeId: string
  phase: PlaceChangePhase | null
  feeAmount: number
  feeCurrency: string
  /** `NONE` ou `DUE` (réglé ensuite par une décision d'administration, pas par le séquestre). */
  feeStatus: string
  recipientMode: string | null
}

/** Écriture : jamais rejouée automatiquement. `body` = champs `recipient*` du Core (voir `designationFields`) + `acceptSupplement`. */
export async function changeRecipient(needId: string, body: Record<string, unknown>): Promise<RecipientChangeResult> {
  const res = await apiClient.patch(`${needBase(needId)}/recipient`, body)
  const d = res.data ?? {}
  const amount = Number(d.feeAmount)
  return {
    changeId: String(d.changeId ?? ''),
    phase: d.phase === 'BEFORE_PICKUP' || d.phase === 'AFTER_PICKUP' ? d.phase : null,
    feeAmount: Number.isFinite(amount) ? amount : 0,
    feeCurrency: typeof d.feeCurrency === 'string' && d.feeCurrency ? d.feeCurrency : 'XAF',
    feeStatus: typeof d.feeStatus === 'string' ? d.feeStatus : 'NONE',
    recipientMode: typeof d.recipientMode === 'string' ? d.recipientMode : null,
  }
}

export async function listRecipientChanges(needId: string): Promise<RecipientChangeLine[]> {
  const res = await apiClient.get(`${needBase(needId)}/recipient-changes`, NO_STORE)
  return normalizeRecipientChanges(res.data)
}

/** Fait renvoyer le code de livraison au destinataire qui le détient (messagerie du colis, ou e-mail et SMS). Le code n'est jamais lu. */
export async function resendDeliveryCode(parcelId: string): Promise<void> {
  await apiClient.post(`/api/v1/parcel-codes/${parcelId}/resend-delivery`)
}
