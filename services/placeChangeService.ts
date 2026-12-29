import apiClient from '@/lib/axios'
import {
  normalizePlaceChange,
  normalizePlaceChanges,
  normalizeQuote,
  normalizeRequested,
  placeBody,
  type NewPlace,
  type PlaceChange,
  type PlaceChangeRequested,
  type PlaceQuote,
} from '@/lib/placeChange'

/**
 * Changer le lieu de livraison (Core, module Go, D-342). L'expéditeur demande, le livreur élu répond avant `expiresAt`.
 *   POST /api/delivery-needs/{needId}/destination-change/quote   prix maintenant (aucune écriture) : 409 NO_COURIER_YET, 422, 503 ROUTE_UNAVAILABLE
 *   POST /api/delivery-needs/{needId}/destination-change         crée la demande PENDING (201) ; 409 SUPPLEMENT_NOT_ACCEPTED / DESTINATION_CHANGE_PENDING
 *   GET  /api/delivery-needs/{needId}/destination-changes        historique de l'expéditeur
 *   POST /api/v1/destination-changes/{id}/cancel                 l'expéditeur reprend sa demande tant que le livreur n'a pas répondu
 *   GET  /api/v1/destination-changes/pending                     boîte du livreur
 *   POST /api/v1/destination-changes/{id}/accept | refuse        réponse du livreur élu (403 sinon ; 409 si déjà close)
 */
const NO_STORE = { headers: { 'Cache-Control': 'no-store' } }
const needBase = (needId: string) => `/api/delivery-needs/${needId}`

/** Devis : une écriture côté HTTP (POST) mais aucune donnée n'est enregistrée ; l'écran le traite comme une lecture. */
export async function quotePlaceChange(needId: string, target: NewPlace): Promise<PlaceQuote> {
  const res = await apiClient.post(`${needBase(needId)}/destination-change/quote`, placeBody(target), NO_STORE)
  return normalizeQuote(res.data)
}

/** Écriture : jamais rejouée automatiquement. `acceptSupplement` = la personne a lu et accepté le montant du devis. */
export async function requestPlaceChange(needId: string, target: NewPlace, acceptSupplement: boolean): Promise<PlaceChangeRequested> {
  const res = await apiClient.post(`${needBase(needId)}/destination-change`, placeBody(target, acceptSupplement))
  return normalizeRequested(res.data)
}

export async function listPlaceChanges(needId: string): Promise<PlaceChange[]> {
  const res = await apiClient.get(`${needBase(needId)}/destination-changes`, NO_STORE)
  return normalizePlaceChanges(res.data)
}

export async function cancelPlaceChange(requestId: string): Promise<PlaceChange | null> {
  const res = await apiClient.post(`/api/v1/destination-changes/${requestId}/cancel`)
  return normalizePlaceChange(res.data)
}

export async function listPendingPlaceChanges(): Promise<PlaceChange[]> {
  const res = await apiClient.get('/api/v1/destination-changes/pending', NO_STORE)
  return normalizePlaceChanges(res.data)
}

export async function respondPlaceChange(requestId: string, accept: boolean): Promise<PlaceChange | null> {
  const res = await apiClient.post(`/api/v1/destination-changes/${requestId}/${accept ? 'accept' : 'refuse'}`)
  return normalizePlaceChange(res.data)
}
