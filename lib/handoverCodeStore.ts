/**
 * Le Core ne renvoie le code de retrait en clair qu'une seule fois, à la réponse du choix du livreur ; ensuite seul le
 * propriétaire d'un besoin Go peut le relire (`/delivery-needs/{id}/handover-codes`). Pour une annonce qui n'a pas de
 * besoin (devis, ancien envoi), on garde ce code dans le navigateur pour ne pas le perdre.
 */
const key = (announcementId: string) => `tnt.pickupCode.${announcementId}`

export function rememberPickupCode(announcementId: string | undefined, code: string | null | undefined): void {
  if (!announcementId || !code) return
  try { window.localStorage.setItem(key(announcementId), code) } catch { /* stockage indisponible */ }
}

export function recallPickupCode(announcementId: string | undefined): string | undefined {
  if (!announcementId) return undefined
  try { return window.localStorage.getItem(key(announcementId)) || undefined } catch { return undefined }
}
