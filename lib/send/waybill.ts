import { countryName, regionName, type SendDraft } from './model'
import { party } from './payload'
import type { SendResult } from './submit'

const where = (p: SendDraft['sender']['place']) => [p.street, p.city, regionName(p.country, p.region), countryName(p.country)].filter(Boolean).join(', ')

/** Données du bordereau PDF (champs attendus par `pdfService`), à partir du brouillon envoyé et du résultat du Core. */
export function waybillData(draft: SendDraft, result: SendResult) {
  const s = party(draft.sender)
  const r = party(draft.recipient)
  const price = result.price?.totalPrice
  return {
    senderFirstName: s.firstName,
    senderLastName: s.lastName,
    senderPhone: s.phone,
    recipientName: `${r.firstName} ${r.lastName}`.trim(),
    recipientPhone: r.phone,
    departurePointName: where(draft.sender.place),
    arrivalPointName: where(draft.recipient.place),
    designation: draft.parcel.designation,
    weight: draft.parcel.weightKg,
    isFragile: draft.parcel.fragile,
    isPerishable: draft.parcel.perishable,
    photo: draft.parcel.photo,
    signatureUrl: draft.signature,
    basePrice: price ?? 0,
    travelPrice: 0,
    noPrice: price == null,
  }
}
