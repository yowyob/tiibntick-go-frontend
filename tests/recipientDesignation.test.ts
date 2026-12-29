import { describe, expect, it } from 'vitest'

import {
  MODE_TRAITS,
  RECIPIENT_MODES,
  designationFields,
  emptyDesignation,
  normalizeAccountSearch,
  ownerMayReadDeliveryCode,
  recipientCodeKey,
  recipientErrorKey,
  recipientHoldsCode,
  revealAtToIso,
  searchQueryOf,
  validateDesignation,
} from '@/lib/recipient'
import { emptyDraft, type SendDraft } from '@/lib/send/model'
import { validateEverything, validateRecipientStep } from '@/lib/send/validation'
import { toNeedPayload } from '@/services/deliveryNeedService'
import fr from '@/locales/fr.json'
import en from '@/locales/en.json'

const contact = (over: Partial<{ firstName: string; lastName: string; phone: string; email: string }> = {}) => ({ firstName: '', lastName: '', phone: '', email: '', ...over })
const des = (mode: (typeof RECIPIENT_MODES)[number], over: Record<string, unknown> = {}) => ({ ...emptyDesignation('fr'), mode, ...over }) as ReturnType<typeof emptyDesignation>
const NOW = new Date('2026-12-25T10:00:00')

const httpError = (status: number, data?: unknown) => ({ response: { status, data } })

describe('destinataire : ce que chaque mode exige', () => {
  it('sans mode choisi, seul le mode manque', () => {
    expect(validateDesignation(emptyDesignation(), contact(), 'cameroun', NOW)).toEqual({ mode: 'required' })
  })

  it('SELF, SURPRISE_SILENT et NO_CONTACT n’exigent rien', () => {
    for (const m of ['SELF', 'SURPRISE_SILENT', 'NO_CONTACT'] as const) expect(validateDesignation(des(m), contact(), 'cameroun', NOW)).toEqual({})
  })

  it('ACCOUNT exige un compte choisi', () => {
    expect(validateDesignation(des('ACCOUNT'), contact(), 'cameroun', NOW)).toEqual({ account: 'account' })
    expect(validateDesignation(des('ACCOUNT', { account: { userId: 'u1', displayName: 'Awa M.' } }), contact(), 'cameroun', NOW)).toEqual({})
  })

  it('EXTERNAL exige nom, prénom et au moins un contact valide', () => {
    expect(validateDesignation(des('EXTERNAL'), contact(), 'cameroun', NOW)).toEqual({ firstName: 'required', lastName: 'required', contact: 'contact' })
    expect(validateDesignation(des('EXTERNAL'), contact({ firstName: 'Bob', lastName: 'K', phone: '12' }), 'cameroun', NOW)).toEqual({ phone: 'phone' })
    expect(validateDesignation(des('EXTERNAL'), contact({ firstName: 'Bob', lastName: 'K', email: 'pas-un-mail' }), 'cameroun', NOW)).toEqual({ email: 'email' })
    expect(validateDesignation(des('EXTERNAL'), contact({ firstName: 'Bob', lastName: 'K', phone: '677123456' }), 'cameroun', NOW)).toEqual({})
    expect(validateDesignation(des('EXTERNAL'), contact({ firstName: 'Bob', lastName: 'K', email: 'bob@mail.cm' }), 'cameroun', NOW)).toEqual({})
  })

  it('SURPRISE_DISCREET : message cadeau borné à 500, date de révélation dans le futur', () => {
    expect(validateDesignation(des('SURPRISE_DISCREET'), contact(), 'cameroun', NOW)).toEqual({})
    expect(validateDesignation(des('SURPRISE_DISCREET', { giftMessage: 'x'.repeat(501) }), contact(), 'cameroun', NOW)).toEqual({ giftMessage: 'gift_long' })
    expect(validateDesignation(des('SURPRISE_DISCREET', { giftMessage: 'x'.repeat(500) }), contact(), 'cameroun', NOW)).toEqual({})
    expect(validateDesignation(des('SURPRISE_DISCREET', { revealAt: '2026-12-24T09:00' }), contact(), 'cameroun', NOW)).toEqual({ revealAt: 'reveal_past' })
    expect(validateDesignation(des('SURPRISE_DISCREET', { revealAt: 'n’importe quoi' }), contact(), 'cameroun', NOW)).toEqual({ revealAt: 'reveal_invalid' })
    expect(validateDesignation(des('SURPRISE_DISCREET', { revealAt: '2026-12-31T09:00' }), contact(), 'cameroun', NOW)).toEqual({})
  })

  it('une surprise silencieuse ignore la date et le message : rien à valider', () => {
    expect(validateDesignation(des('SURPRISE_SILENT', { revealAt: '2020-01-01T00:00', giftMessage: 'x'.repeat(900) }), contact({ phone: '1' }), 'cameroun', NOW)).toEqual({})
  })

  it('chaque mode a ses traits et un texte fr/en', () => {
    for (const m of RECIPIENT_MODES) {
      expect(MODE_TRAITS[m]).toBeTruthy()
      for (const part of ['title', 'text', 'code']) {
        const key = `recipient.mode.${m.toLowerCase()}.${part}`
        expect((fr.go as Record<string, string>)[key], key).toBeTruthy()
        expect((en.go as Record<string, string>)[key], key).toBeTruthy()
      }
    }
  })
})

describe('destinataire : corps envoyé au Core', () => {
  it('ne garde que ce que le mode garde, contacts au format international', () => {
    expect(designationFields(des('SELF'), contact({ firstName: 'x', phone: '12', email: 'a@b.cd' }), 'cameroun')).toEqual({ recipientMode: 'SELF' })
    expect(designationFields(des('NO_CONTACT'), contact({ phone: '677123456' }), 'cameroun')).toMatchObject({ recipientMode: 'NO_CONTACT' })
    expect(designationFields(des('NO_CONTACT'), contact({ phone: '677123456' }), 'cameroun')).not.toHaveProperty('recipientPhone')
    expect(designationFields(des('ACCOUNT', { account: { userId: 'u1', displayName: 'Awa M.' }, language: 'en' }), contact({ email: 'a@b.cd' }), 'cameroun'))
      .toEqual({ recipientMode: 'ACCOUNT', recipientUserId: 'u1', recipientLanguage: 'en' })
    expect(designationFields(des('EXTERNAL', { language: 'fr' }), contact({ firstName: ' Bob ', lastName: 'K', phone: '677123456', email: ' bob@mail.cm ' }), 'cameroun'))
      .toEqual({ recipientMode: 'EXTERNAL', recipientFirstName: 'Bob', recipientLastName: 'K', recipientPhone: '+237677123456', recipientEmail: 'bob@mail.cm', recipientLanguage: 'fr' })
  })

  it('surprise discrète : message, date de révélation en ISO, langue', () => {
    const f = designationFields(des('SURPRISE_DISCREET', { giftMessage: ' Joyeux anniversaire ', revealAt: '2026-12-31T09:00', language: 'fr' }), contact({ email: 'bob@mail.cm' }), 'cameroun')
    expect(f).toMatchObject({ recipientMode: 'SURPRISE_DISCREET', giftMessage: 'Joyeux anniversaire', recipientEmail: 'bob@mail.cm', recipientLanguage: 'fr' })
    expect(f.revealAt).toBe(new Date('2026-12-31T09:00').toISOString())
    expect(revealAtToIso('')).toBeNull()
    expect(revealAtToIso('nope')).toBeNull()
  })

  it('le besoin Go remplace les contacts hérités par la désignation du mode', () => {
    const payload = toNeedPayload({
      title: 'T',
      sender: { firstName: 'Ada' },
      recipient: { firstName: 'Ancien', lastName: 'Nom', phone: '+237600000002', email: 'ancien@mail.cm' },
      recipientFields: designationFields(des('SELF'), contact(), 'cameroun'),
      pickupAddress: {}, deliveryAddress: {}, packet: {},
    })
    expect(payload.recipientMode).toBe('SELF')
    for (const k of ['recipientFirstName', 'recipientLastName', 'recipientPhone', 'recipientEmail']) expect(payload, k).not.toHaveProperty(k)
    // sans désignation (annonce Freelancer, anciens appels) : comme avant
    const legacy = toNeedPayload({ title: 'T', sender: {}, recipient: { firstName: 'Bob', phone: '+237600000002' }, pickupAddress: {}, deliveryAddress: {}, packet: {} })
    expect(legacy).toMatchObject({ recipientFirstName: 'Bob', recipientPhone: '+237600000002' })
    expect(legacy).not.toHaveProperty('recipientMode')
  })
})

describe('destinataire : validation du parcours d’envoi', () => {
  const filled = (): SendDraft => {
    const d = emptyDraft()
    d.mode = 'go'
    d.sender = { ...d.sender, firstName: 'Ada', lastName: 'L', phone: '677123456', place: { ...d.sender.place, street: 'Rue 1' } }
    d.recipient = { ...d.recipient, place: { ...d.recipient.place, street: 'Carrefour Bastos' } }
    d.parcel = { ...d.parcel, designation: 'Ordinateur', weightKg: '2' }
    return d
  }

  it('en mode Go, le mode du destinataire et l’adresse sont exigés ; nom et téléphone ne le sont plus pour SELF', () => {
    const d = filled()
    expect(validateRecipientStep(d, NOW)).toEqual({ 'recipient.mode': 'required' })
    d.designation = des('SELF')
    expect(validateRecipientStep(d, NOW)).toEqual({})
    d.recipient.place.street = ''
    expect(validateRecipientStep(d, NOW)).toEqual({ 'recipient.place.street': 'required' })
  })

  it('les erreurs portent le préfixe du champ du formulaire', () => {
    const d = filled()
    d.designation = des('EXTERNAL')
    expect(validateRecipientStep(d, NOW)).toEqual({ 'recipient.firstName': 'required', 'recipient.lastName': 'required', 'recipient.contact': 'contact' })
    expect(Object.keys(validateEverything(d, NOW)).length).toBe(3)
  })

  it('en mode Freelancer rien ne change : prénom, nom et téléphone restent exigés, aucun mode', () => {
    const d = filled()
    d.mode = 'freelancer'
    expect(validateRecipientStep(d, NOW)).toMatchObject({ 'recipient.firstName': 'required', 'recipient.phone': 'required' })
    expect(validateRecipientStep(d, NOW)).not.toHaveProperty('recipient.mode')
  })
})

describe('destinataire : recherche de compte', () => {
  it('une adresse e-mail ou un numéro, sinon rien', () => {
    expect(searchQueryOf(' awa@mail.cm ', 'cameroun')).toEqual({ email: 'awa@mail.cm' })
    expect(searchQueryOf('677 12 34 56', 'cameroun')).toEqual({ phone: '+237677123456' })
    expect(searchQueryOf('awa@', 'cameroun')).toBeNull()
    expect(searchQueryOf('12', 'cameroun')).toBeNull()
    expect(searchQueryOf('   ', 'cameroun')).toBeNull()
  })

  it('lit la réponse du Core : trouvé, soi-même, personne — jamais plus qu’un nom abrégé', () => {
    expect(normalizeAccountSearch({ found: true, you: false, userId: 'u1', displayName: 'Awa M.', phone: '+237677123456' }))
      .toEqual({ found: true, you: false, account: { userId: 'u1', displayName: 'Awa M.' } })
    expect(normalizeAccountSearch({ found: true, you: true, userId: 'me' })).toEqual({ found: true, you: true })
    expect(normalizeAccountSearch({ found: false })).toEqual({ found: false })
    expect(normalizeAccountSearch({ found: true })).toEqual({ found: false })
    expect(normalizeAccountSearch(undefined)).toEqual({ found: false })
  })
})

describe('destinataire : erreurs du Core par code', () => {
  const codes = {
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
  }
  it.each(Object.entries(codes))('%s → %s, traduit en fr et en', (code, key) => {
    const status = code === 'SUPPLEMENT_NOT_ACCEPTED' || code === 'PARCEL_CLOSED' || code === 'RECIPIENT_NOTHING_CHANGED' ? 409 : 400
    expect(recipientCodeKey(httpError(status, { code }))).toBe(key)
    expect(recipientErrorKey(httpError(status, { code }))).toBe(key)
    expect((fr.go as Record<string, string>)[key]).toBeTruthy()
    expect((en.go as Record<string, string>)[key]).toBeTruthy()
  })

  it('sans code connu : le statut parle, le message du serveur reste pour les autres refus', () => {
    expect(recipientCodeKey(httpError(500, {}))).toBeNull()
    expect(recipientErrorKey({ code: 'ERR_NETWORK' })).toBe('recipient.err.offline')
    expect(recipientErrorKey(httpError(429, {}))).toBe('recipient.err.rate')
    expect(recipientErrorKey(httpError(503, {}))).toBe('recipient.err.server')
    expect(recipientErrorKey(httpError(400, {}))).toBeNull()
  })
})

describe('code de livraison : qui peut le lire', () => {
  it('le propriétaire ne le voit que si le Core dit qu’il le détient', () => {
    expect(ownerMayReadDeliveryCode({ deliveryCode: '123456', deliveryCodeHolder: 'OWNER' })).toBe(true)
    expect(ownerMayReadDeliveryCode({ deliveryCode: '123456', deliveryCodeHolder: 'RECIPIENT' })).toBe(false)
    expect(ownerMayReadDeliveryCode({ deliveryCode: '123456' })).toBe(false)
    expect(ownerMayReadDeliveryCode({ deliveryCodeHolder: 'OWNER' })).toBe(false)
    expect(recipientHoldsCode({ deliveryCodeHolder: 'RECIPIENT' })).toBe(true)
    expect(recipientHoldsCode({ deliveryCodeHolder: 'OWNER' })).toBe(false)
  })
})
