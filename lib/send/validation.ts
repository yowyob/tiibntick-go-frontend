import { validateDesignation, type RecipientContact } from '@/lib/recipient'
import type { PartyDraft, SendDraft } from './model'
import { validateParcel, validateRecipient, validateSender, type FieldErrors } from './payload'

/** Identité et contacts du destinataire, sans l'adresse. */
export const contactOf = (p: PartyDraft): RecipientContact => ({ firstName: p.firstName, lastName: p.lastName, phone: p.phone, email: p.email })

/**
 * Étape « destinataire ». En mode Go (besoin de livraison) : le mode du destinataire décide des champs exigés, l'adresse l'est
 * toujours. En mode Freelancer (annonce) : les champs d'avant, le Core n'y connaît pas de mode de destinataire.
 */
export function validateRecipientStep(d: SendDraft, now?: Date): FieldErrors {
  if (d.mode !== 'go') return validateRecipient(d)
  const e: FieldErrors = {}
  const found = validateDesignation(d.designation, contactOf(d.recipient), d.recipient.place.country, now)
  for (const [k, v] of Object.entries(found)) e[`recipient.${k}`] = v
  if (!d.recipient.place.city.trim()) e['recipient.place.city'] = 'required'
  if (!d.recipient.place.street.trim()) e['recipient.place.street'] = 'required'
  return e
}

/** Champs encore à corriger avant l'envoi (toutes les étapes), pour le récapitulatif. */
export function validateEverything(d: SendDraft, now?: Date): FieldErrors {
  return { ...(d.mode ? {} : { mode: 'required' }), ...validateSender(d), ...validateRecipientStep(d, now), ...validateParcel(d) }
}
