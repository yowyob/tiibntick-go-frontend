import { dialCodeOf, countryName, regionName, type PartyDraft, type PlaceDraft, type SendDraft, type Vehicle } from './model'

/* ───────────── Téléphone ───────────── */

/**
 * Forme internationale d'un numéro saisi. « 6 77 12 34 56 » au Cameroun → « +237677123456 » ;
 * « 00237… » ou « +237… » restent tels quels ; le 0 de tête d'un numéro national est retiré.
 */
export function normalizePhone(raw: string, country: string): string {
  const compact = raw.replace(/[\s.\-()]/g, '')
  if (!compact) return ''
  if (compact.startsWith('+')) return compact
  if (compact.startsWith('00')) return `+${compact.slice(2)}`
  return `${dialCodeOf(country)}${compact.replace(/^0+/, '')}`
}

/** Un numéro international plausible : « + » puis 8 à 15 chiffres. */
export const isValidPhone = (normalized: string): boolean => /^\+\d{8,15}$/.test(normalized)

export const isValidEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())

/* ───────────── Validation par étape ───────────── */

export type FieldErrors = Record<string, string>

const need = (errors: FieldErrors, key: string, value: string, code: string) => {
  if (!value.trim()) errors[key] = code
}

function validateParty(p: PartyDraft, prefix: string, withEmailRequired: boolean): FieldErrors {
  const e: FieldErrors = {}
  need(e, `${prefix}.firstName`, p.firstName, 'required')
  need(e, `${prefix}.lastName`, p.lastName, 'required')
  need(e, `${prefix}.phone`, p.phone, 'required')
  if (p.phone.trim() && !isValidPhone(normalizePhone(p.phone, p.place.country))) e[`${prefix}.phone`] = 'phone'
  if (withEmailRequired) need(e, `${prefix}.email`, p.email, 'required')
  if (p.email.trim() && !isValidEmail(p.email)) e[`${prefix}.email`] = 'email'
  need(e, `${prefix}.place.city`, p.place.city, 'required')
  need(e, `${prefix}.place.street`, p.place.street, 'required')
  return e
}

export const validateSender = (d: SendDraft) => validateParty(d.sender, 'sender', false)
export const validateRecipient = (d: SendDraft) => validateParty(d.recipient, 'recipient', false)

const positive = (v: string) => {
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) && n > 0
}

export function validateParcel(d: SendDraft): FieldErrors {
  const e: FieldErrors = {}
  need(e, 'parcel.designation', d.parcel.designation, 'required')
  if (!positive(d.parcel.weightKg)) e['parcel.weightKg'] = d.parcel.weightKg.trim() ? 'positive' : 'required'
  if (d.parcel.declaredValue.trim() && num(d.parcel.declaredValue) === undefined) e['parcel.declaredValue'] = 'positive'
  else if (d.parcel.declaredValue.trim() && (num(d.parcel.declaredValue) as number) < 0) e['parcel.declaredValue'] = 'positive'
  for (const k of ['lengthCm', 'widthCm', 'heightCm'] as const) {
    if (d.parcel[k].trim() && !positive(d.parcel[k])) e[`parcel.${k}`] = 'positive'
  }
  return e
}

/** Champs encore à corriger avant l'envoi (toutes les étapes), pour le récapitulatif. */
export function validateAll(d: SendDraft): FieldErrors {
  return { ...(d.mode ? {} : { mode: 'required' }), ...validateSender(d), ...validateRecipient(d), ...validateParcel(d) }
}

/* ───────────── Contrat Core ───────────── */

const num = (v: string): number | undefined => {
  if (!v.trim()) return undefined
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

/**
 * Adresse au format du Core : `AddressDTO = { type, address: { street, landmark, quarter, city, region, country,
 * coordinates: { latitude, longitude } } }`. Le Core ne lit PAS une adresse « à plat » (street/city au premier niveau) :
 * elle serait ignorée en silence.
 */
export function toAddressDTO(place: PlaceDraft, type: 'PRIMARY' | 'SECONDARY') {
  const hasCoords = Number.isFinite(place.latitude) && Number.isFinite(place.longitude) && !(place.latitude === 0 && place.longitude === 0)
  return {
    type,
    address: {
      street: place.street.trim() || undefined,
      landmark: place.landmark.trim() || undefined,
      quarter: place.district.trim() || undefined,
      city: place.city.trim(),
      region: regionName(place.country, place.region),
      country: countryName(place.country),
      ...(hasCoords ? { coordinates: { latitude: place.latitude, longitude: place.longitude } } : {}),
    },
  }
}

export function toPacket(d: SendDraft) {
  const p = d.parcel
  return {
    designation: p.designation.trim(),
    description: p.description.trim() || undefined,
    weight: num(p.weightKg),
    declaredValue: num(p.declaredValue),
    length: num(p.lengthCm),
    width: num(p.widthCm),
    height: num(p.heightCm),
    fragile: p.fragile,
    isPerishable: p.perishable,
    photoPacket: p.photo || undefined,
  }
}

export const parcelTitle = (designation: string) => designation.trim()

export function party(p: PartyDraft) {
  return {
    firstName: p.firstName.trim(),
    lastName: p.lastName.trim(),
    phone: normalizePhone(p.phone, p.place.country),
    email: p.email.trim(),
  }
}

export const vehicleCsv = (vehicles: Vehicle[]) => vehicles.join(',')

export interface RouteEstimate {
  distanceKm: number
  durationMinutes: number
}
