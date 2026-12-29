import { errorStatus } from '@/lib/client/errors'
import { errorCodeOf } from '@/lib/parcelCodes'
import { isValidEmail, isValidPhone, normalizePhone, type FieldErrors } from '@/lib/send/payload'

/**
 * Le destinataire d'un colis Go : six situations (cinq modes, dont deux variantes de surprise), recherche de compte,
 * messages d'erreur par code du Core. Logique pure : aucun réseau, aucun DOM.
 */
export const RECIPIENT_MODES = ['SELF', 'ACCOUNT', 'EXTERNAL', 'SURPRISE_DISCREET', 'SURPRISE_SILENT', 'NO_CONTACT'] as const
export type RecipientMode = (typeof RECIPIENT_MODES)[number]

export const RECIPIENT_LANGUAGES = ['fr', 'en'] as const
export type RecipientLanguage = (typeof RECIPIENT_LANGUAGES)[number]

/** Longueur maximale du message cadeau (le Core refuse au-delà : GIFT_MESSAGE_TOO_LONG). */
export const GIFT_MESSAGE_MAX = 500

export interface RecipientAccount {
  userId: string
  /** Nom abrégé donné par le Core (« Awa M. ») : jamais un téléphone ni un e-mail. */
  displayName: string
}

/** Ce que l'expéditeur choisit en plus des coordonnées de la personne. */
export interface RecipientDesignation {
  mode: RecipientMode | null
  account: RecipientAccount | null
  /** Valeur d'un champ `datetime-local` (« 2026-12-31T09:00 », heure locale) ; vide = à l'arrivée du livreur. */
  revealAt: string
  giftMessage: string
  language: RecipientLanguage
}

/** Identité et contacts saisis (les mêmes champs que `PartyDraft`, sans l'adresse). */
export interface RecipientContact {
  firstName: string
  lastName: string
  phone: string
  email: string
}

export const emptyDesignation = (language: RecipientLanguage = 'fr'): RecipientDesignation => ({ mode: null, account: null, revealAt: '', giftMessage: '', language })

/** Ce que chaque mode demande à l'écran : de quoi dire quels champs montrer et quoi exiger. */
export interface ModeTraits {
  /** Prénom et nom : jamais demandés, facultatifs, ou obligatoires. */
  names: 'none' | 'optional' | 'required'
  /** E-mail / téléphone : jamais demandés, facultatifs, ou au moins un des deux. */
  contacts: 'none' | 'optional' | 'one'
  account: boolean
  gift: boolean
  language: boolean
}

export const MODE_TRAITS: Record<RecipientMode, ModeTraits> = {
  SELF: { names: 'none', contacts: 'none', account: false, gift: false, language: false },
  ACCOUNT: { names: 'none', contacts: 'none', account: true, gift: false, language: true },
  EXTERNAL: { names: 'required', contacts: 'one', account: false, gift: false, language: true },
  SURPRISE_DISCREET: { names: 'optional', contacts: 'optional', account: false, gift: true, language: true },
  SURPRISE_SILENT: { names: 'optional', contacts: 'none', account: false, gift: false, language: false },
  NO_CONTACT: { names: 'optional', contacts: 'none', account: false, gift: false, language: false },
}

export const isRecipientMode = (v: unknown): v is RecipientMode => typeof v === 'string' && (RECIPIENT_MODES as readonly string[]).includes(v)

/** Heure locale d'un champ `datetime-local` → instant ISO 8601 ; `null` si vide ou illisible. */
export function revealAtToIso(local: string): string | null {
  if (!local.trim()) return null
  const d = new Date(local)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** Valeur minimale d'un champ `datetime-local` : maintenant, à la minute, en heure locale. */
export function nowAsLocalInput(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`
}

/**
 * Erreurs de saisie propres au mode choisi. Les clés (`mode`, `account`, `firstName`…) se préfixent par l'appelant ; la valeur
 * est un code traduit par `send.errors.<code>`.
 */
export function validateDesignation(d: RecipientDesignation, c: RecipientContact, country: string, now: Date = new Date()): FieldErrors {
  const e: FieldErrors = {}
  if (!d.mode) { e.mode = 'required'; return e }
  const t = MODE_TRAITS[d.mode]
  if (t.account && !d.account) e.account = 'account'
  if (t.names === 'required') {
    if (!c.firstName.trim()) e.firstName = 'required'
    if (!c.lastName.trim()) e.lastName = 'required'
  }
  if (t.contacts !== 'none') {
    const phone = c.phone.trim() ? normalizePhone(c.phone, country) : ''
    if (c.phone.trim() && !isValidPhone(phone)) e.phone = 'phone'
    if (c.email.trim() && !isValidEmail(c.email)) e.email = 'email'
    if (t.contacts === 'one' && !c.phone.trim() && !c.email.trim()) e.contact = 'contact'
  }
  if (t.gift) {
    if (d.giftMessage.trim().length > GIFT_MESSAGE_MAX) e.giftMessage = 'gift_long'
    const at = revealAtToIso(d.revealAt)
    if (d.revealAt.trim() && !at) e.revealAt = 'reveal_invalid'
    else if (at && new Date(at).getTime() <= now.getTime()) e.revealAt = 'reveal_past'
  }
  return e
}

/** Champs du corps du Core pour ce mode : seulement ce que le mode garde (le Core refuse un contact mal formé même ignoré). */
export function designationFields(d: RecipientDesignation, c: RecipientContact, country: string): Record<string, unknown> {
  if (!d.mode) return {}
  const t = MODE_TRAITS[d.mode]
  const clean = (v: string) => (v.trim() ? v.trim() : undefined)
  const out: Record<string, unknown> = { recipientMode: d.mode }
  if (t.account && d.account) out.recipientUserId = d.account.userId
  if (t.names !== 'none') {
    out.recipientFirstName = clean(c.firstName)
    out.recipientLastName = clean(c.lastName)
  }
  if (t.contacts !== 'none') {
    out.recipientEmail = clean(c.email)
    out.recipientPhone = c.phone.trim() ? normalizePhone(c.phone, country) : undefined
  }
  if (t.gift) {
    out.giftMessage = clean(d.giftMessage)
    out.revealAt = revealAtToIso(d.revealAt) ?? undefined
  }
  if (t.language) out.recipientLanguage = d.language
  return out
}

/** Un résultat de la recherche de compte : trouvé (avec nom abrégé), la personne elle-même, ou personne. */
export type AccountSearchResult =
  | { found: true; you: false; account: RecipientAccount }
  | { found: true; you: true }
  | { found: false }

export function normalizeAccountSearch(raw: any): AccountSearchResult {
  const d = raw?.data && typeof raw.data === 'object' && !('found' in raw) ? raw.data : raw ?? {}
  if (d.found !== true) return { found: false }
  if (d.you === true) return { found: true, you: true }
  const userId = typeof d.userId === 'string' && d.userId ? d.userId : null
  if (!userId) return { found: false }
  return { found: true, you: false, account: { userId, displayName: typeof d.displayName === 'string' ? d.displayName : '' } }
}

/** Ce que la personne a tapé dans la recherche : une adresse e-mail (contient « @ ») ou un numéro. */
export function searchQueryOf(raw: string, country: string): { email?: string; phone?: string } | null {
  const v = raw.trim()
  if (!v) return null
  if (v.includes('@')) return isValidEmail(v) ? { email: v } : null
  const phone = normalizePhone(v, country)
  return isValidPhone(phone) ? { phone } : null
}

// ── Erreurs du Core, par code ─────────────────────────────────────────────────────────────────────────────────────

const CODES: Record<string, string> = {
  RECIPIENT_MODE_UNKNOWN: 'recipient.err.mode_unknown',
  RECIPIENT_ACCOUNT_REQUIRED: 'recipient.err.account_required',
  RECIPIENT_ACCOUNT_UNKNOWN: 'recipient.err.account_unknown',
  RECIPIENT_IS_SENDER: 'recipient.err.is_sender',
  RECIPIENT_CONTACT_REQUIRED: 'recipient.err.contact_required',
  RECIPIENT_CONTACT_INVALID: 'recipient.err.contact_invalid',
  REVEAL_AT_IN_THE_PAST: 'recipient.err.reveal_past',
  GIFT_MESSAGE_TOO_LONG: 'recipient.err.gift_long',
  RECIPIENT_NOTHING_CHANGED: 'recipient.err.nothing_changed',
  SUPPLEMENT_NOT_ACCEPTED: 'recipient.err.supplement_not_accepted',
  PARCEL_CLOSED: 'recipient.err.parcel_closed',
  QUERY_REQUIRED: 'recipient.err.query_required',
}

/** Étape de l'envoi que corrige chaque code (pour proposer « Corriger le destinataire »). */
export const isRecipientCode = (err: unknown): boolean => errorCodeOf(err) in CODES && !['SUPPLEMENT_NOT_ACCEPTED', 'PARCEL_CLOSED', 'QUERY_REQUIRED'].includes(errorCodeOf(err))

/** Clé de traduction d'un refus qui porte un code connu du destinataire ; `null` sinon (le message du serveur reste le meilleur). */
export const recipientCodeKey = (err: unknown): string | null => CODES[errorCodeOf(err)] ?? null

/**
 * Clé de traduction du refus du Core pour le destinataire (création, changement, recherche) ; `null` quand le refus n'a pas de code
 * connu, l'appelant montre alors le message du serveur.
 */
export function recipientErrorKey(err: unknown): string | null {
  const byCode = recipientCodeKey(err)
  if (byCode) return byCode
  const status = errorStatus(err)
  if (status === 0) return 'recipient.err.offline'
  if (status === 429) return 'recipient.err.rate'
  if (status === 403) return 'recipient.err.forbidden'
  if (status === 404) return 'recipient.err.not_found'
  if (status !== undefined && status >= 500) return 'recipient.err.server'
  return null
}

// ── Codes de remise : qui les lit ─────────────────────────────────────────────────────────────────────────────────

export type CodeHolder = 'OWNER' | 'RECIPIENT'

/**
 * Le code de livraison ne s'affiche que si le Core dit que l'expéditeur le détient ET qu'il l'a donné. Un titulaire inconnu ou
 * `RECIPIENT` : rien n'est affiché, même si un code se trouvait dans la réponse.
 */
export function ownerMayReadDeliveryCode(h: { deliveryCode?: string; deliveryCodeHolder?: string }): boolean {
  return h.deliveryCodeHolder === 'OWNER' && !!h.deliveryCode
}

/** Le destinataire seul détient le code : l'expéditeur peut seulement le faire renvoyer. */
export const recipientHoldsCode = (h: { deliveryCodeHolder?: string }): boolean => h.deliveryCodeHolder === 'RECIPIENT'
