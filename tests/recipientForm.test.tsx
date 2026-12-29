// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createElement, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HandoverCodesCard } from '@/components/client/HandoverCodesCard'
import { IncomingParcels } from '@/components/parcel/IncomingParcels'
import { forgetParties } from '@/components/parcel/useParcelParties'
import { RecipientDesignationFields } from '@/components/send/RecipientDesignationFields'
import { RecipientStep } from '@/components/send/RecipientStep'
import { ReviewStep } from '@/components/send/ReviewStep'
import { I18nProvider } from '@/context/I18nContext'
import { emptyDesignation, type RecipientContact, type RecipientDesignation } from '@/lib/recipient'
import { normalizeIncomingPage } from '@/lib/incomingParcels'
import { emptyDraft, type SendDraft } from '@/lib/send/model'
import en from '@/locales/en.json'
import fr from '@/locales/fr.json'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
// Le récapitulatif utilise des blocs animés à l'apparition (framer-motion) : jsdom n'a pas IntersectionObserver.
;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }

const recipient = vi.hoisted(() => ({ searchRecipientAccount: vi.fn(), resendDeliveryCode: vi.fn() }))
const needs = vi.hoisted(() => ({ cachedNeedsOf: vi.fn(), getHandoverCodes: vi.fn() }))
const codes = vi.hoisted(() => ({ listIncomingParcels: vi.fn(), getParcelParties: vi.fn(), sendParcelCode: vi.fn(), forwardParcelCode: vi.fn(), revealParcelCode: vi.fn() }))
const chat = vi.hoisted(() => ({ listParcelMessages: vi.fn(), postParcelMessage: vi.fn(), markParcelRead: vi.fn(), listParcelThreads: vi.fn(), openParcelStream: vi.fn() }))
vi.mock('@/services/recipientService', () => recipient)
vi.mock('@/services/parcelCodeService', () => codes)
vi.mock('@/services/parcelChatService', () => chat)
vi.mock('@/services/deliveryNeedService', async (orig) => ({ ...(await orig<typeof import('@/services/deliveryNeedService')>()), ...needs }))
vi.mock('@/services/relayDirectoryService', () => ({ listRelayChoicesNear: vi.fn().mockResolvedValue([]), listRelayChoices: vi.fn().mockResolvedValue([]), hasRoom: () => true }))
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me', firstName: 'Awa', lastName: 'Dest' } }) }))
vi.mock('@/context/AccountContext', () => ({ useAccount: () => ({ account: { userId: 'me' } }) }))
vi.mock('@/components/send/SignaturePad', () => ({ SignaturePad: () => null }))
vi.mock('@/components/send/PlaceFields', async () => {
  const React = await import('react')
  return { PlaceFields: ({ prefix }: { prefix: string }) => React.createElement('div', { 'data-testid': 'place-fields', 'data-prefix': prefix }) }
})
vi.mock('@/components/send/ContactPicker', async () => ({ ContactPicker: () => null }))

const wrap = (el: React.ReactElement, lang: 'fr' | 'en' = 'fr') =>
  createElement(I18nProvider, { initialLanguage: lang, initialBundle: (lang === 'fr' ? fr : en) as any } as any, el)
const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
const httpError = (status: number, code?: string) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data: code ? { status, code } : { status } } })

beforeEach(() => {
  forgetParties()
  for (const f of [...Object.values(recipient), ...Object.values(needs), ...Object.values(codes), ...Object.values(chat)]) f.mockReset()
  chat.listParcelMessages.mockResolvedValue([])
  chat.listParcelThreads.mockResolvedValue([])
  chat.markParcelRead.mockResolvedValue(0)
  chat.openParcelStream.mockReturnValue(() => {})
})
afterEach(() => { cleanup(); window.localStorage.removeItem('token') })

/** Le formulaire du destinataire, avec son état (comme dans l'envoi et dans le changement de destinataire). */
function Harness({ initial, onState }: { initial?: Partial<RecipientDesignation>; onState?: (d: RecipientDesignation, c: RecipientContact) => void }) {
  const [d, setD] = useState<RecipientDesignation>({ ...emptyDesignation('fr'), ...initial })
  const [c, setC] = useState<RecipientContact>({ firstName: '', lastName: '', phone: '', email: '' })
  onState?.(d, c)
  return createElement(RecipientDesignationFields, { designation: d, onDesignation: setD, contact: c, onContact: setC, country: 'cameroun', errors: {} })
}
const mode = (id: string) => screen.getByTestId(`recipient-mode-${id}`)

describe('formulaire du destinataire : les champs suivent le mode', () => {
  it('six modes proposés, aucun champ avant d’en choisir un', () => {
    render(wrap(createElement(Harness)))
    expect(screen.getAllByRole('radio')).toHaveLength(6)
    expect(screen.queryByTestId('recipient-mode-code-note')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('« Moi-même », « Surprise silencieuse » et « Sans contact » : aucun champ de contact ni de langue', () => {
    render(wrap(createElement(Harness)))
    for (const m of ['SELF', 'SURPRISE_SILENT', 'NO_CONTACT']) {
      fireEvent.click(mode(m))
      expect(mode(m).getAttribute('aria-checked')).toBe('true')
      expect(screen.queryByLabelText(/^E-mail/)).toBeNull()
      expect(screen.queryByTestId('recipient-language')).toBeNull()
      expect(screen.queryByTestId('recipient-gift-message')).toBeNull()
    }
  })

  it('« Une personne sans compte » : identité obligatoire, e-mail, téléphone, langue', () => {
    render(wrap(createElement(Harness)))
    fireEvent.click(mode('EXTERNAL'))
    expect(screen.getByLabelText(/^Prénom/)).toBeTruthy()
    expect(screen.getByLabelText(/^E-mail/)).toBeTruthy()
    expect(screen.getByLabelText(/^Téléphone/)).toBeTruthy()
    expect(screen.getByTestId('recipient-language')).toBeTruthy()
    expect(screen.getByTestId('recipient-mode-code-note').textContent).toMatch(/Vous ne le lisez pas/)
  })

  it('surprise avec message : message cadeau (compteur), date de révélation, langue', () => {
    let state: RecipientDesignation | undefined
    render(wrap(createElement(Harness, { onState: (d) => { state = d } })))
    fireEvent.click(mode('SURPRISE_DISCREET'))
    fireEvent.change(screen.getByTestId('recipient-gift-message'), { target: { value: 'Joyeux anniversaire' } })
    expect(screen.getByText(/500 caractères au plus ; il en reste 481/)).toBeTruthy()
    fireEvent.change(screen.getByTestId('recipient-reveal-at'), { target: { value: '2027-01-01T09:00' } })
    fireEvent.change(screen.getByTestId('recipient-language'), { target: { value: 'en' } })
    expect(state).toMatchObject({ mode: 'SURPRISE_DISCREET', giftMessage: 'Joyeux anniversaire', revealAt: '2027-01-01T09:00', language: 'en' })
  })

  it('en anglais', () => {
    render(wrap(createElement(Harness), 'en'))
    expect(screen.getByText('Who receives the parcel?')).toBeTruthy()
    fireEvent.click(mode('EXTERNAL'))
    expect(screen.getByLabelText(/^First name/)).toBeTruthy()
  })
})

describe('formulaire du destinataire : recherche de compte', () => {
  const open = () => { render(wrap(createElement(Harness))); fireEvent.click(mode('ACCOUNT')) }
  const type = (v: string) => fireEvent.change(screen.getByTestId('recipient-account-query'), { target: { value: v } })

  it('trouvé : nom abrégé seulement ; choisir ; changer', async () => {
    recipient.searchRecipientAccount.mockResolvedValue({ found: true, you: false, account: { userId: 'u-awa', displayName: 'Awa M.' } })
    let state: RecipientDesignation | undefined
    render(wrap(createElement(Harness, { onState: (d) => { state = d } })))
    fireEvent.click(mode('ACCOUNT'))
    type('awa@mail.cm')
    fireEvent.click(screen.getByTestId('recipient-account-search'))
    await settle()
    expect(recipient.searchRecipientAccount).toHaveBeenCalledWith({ email: 'awa@mail.cm' })
    expect(screen.getByTestId('recipient-account-found').textContent).toMatch(/Awa M\./)
    expect(document.body.textContent).not.toMatch(/awa@mail\.cm.*awa@mail\.cm/)
    fireEvent.click(screen.getByTestId('recipient-account-pick'))
    expect(state?.account).toEqual({ userId: 'u-awa', displayName: 'Awa M.' })
    expect(screen.getByTestId('recipient-account-chosen').textContent).toMatch(/Awa M\./)
    fireEvent.click(within(screen.getByTestId('recipient-account-chosen')).getByRole('button'))
    expect(state?.account).toBeNull()
    expect(screen.getByTestId('recipient-account-query')).toBeTruthy()
  })

  it('un numéro est mis au format international avant la recherche', async () => {
    recipient.searchRecipientAccount.mockResolvedValue({ found: false })
    open()
    type('677 12 34 56')
    fireEvent.click(screen.getByTestId('recipient-account-search'))
    await settle()
    expect(recipient.searchRecipientAccount).toHaveBeenCalledWith({ phone: '+237677123456' })
    expect(screen.getByTestId('recipient-account-none').textContent).toMatch(/Aucun compte TiiBnTick ne correspond/)
  })

  it('c’est le compte de la personne elle-même : on le dit, on ne le propose pas', async () => {
    recipient.searchRecipientAccount.mockResolvedValue({ found: true, you: true })
    open()
    type('moi@mail.cm')
    fireEvent.click(screen.getByTestId('recipient-account-search'))
    await settle()
    expect(screen.getByTestId('recipient-account-you').textContent).toMatch(/Moi-même/)
    expect(screen.queryByTestId('recipient-account-pick')).toBeNull()
  })

  it('saisie illisible : aucun appel ; échec (429) : message, la saisie reste, « Réessayer » relance une fois', async () => {
    recipient.searchRecipientAccount.mockRejectedValueOnce(httpError(429)).mockResolvedValueOnce({ found: false })
    open()
    type('abc')
    fireEvent.click(screen.getByTestId('recipient-account-search'))
    await settle()
    expect(recipient.searchRecipientAccount).not.toHaveBeenCalled()
    expect(screen.getByText(/adresse e-mail complète ou un numéro de téléphone valide/)).toBeTruthy()
    type('trop@mail.cm')
    fireEvent.click(screen.getByTestId('recipient-account-search'))
    await settle()
    const failure = screen.getByTestId('recipient-account-failure')
    expect(failure.textContent).toMatch(/Trop de recherches à la suite/)
    expect((screen.getByTestId('recipient-account-query') as HTMLInputElement).value).toBe('trop@mail.cm')
    expect(recipient.searchRecipientAccount).toHaveBeenCalledTimes(1)
    fireEvent.click(within(failure).getByRole('button', { name: /Réessayer/ }))
    await settle()
    expect(recipient.searchRecipientAccount).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('recipient-account-none')).toBeTruthy()
  })
})

describe('étape « destinataire » de l’envoi et récapitulatif', () => {
  const draft = (over: Partial<SendDraft> = {}): SendDraft => ({ ...emptyDraft(), mode: 'go', ...over })

  it('l’adresse n’apparaît qu’après le choix du mode', () => {
    const noop = vi.fn()
    const { rerender } = render(wrap(createElement(RecipientStep, { draft: draft(), onChange: noop, errors: {} })))
    expect(screen.queryByTestId('place-fields')).toBeNull()
    rerender(wrap(createElement(RecipientStep, { draft: draft({ designation: { ...emptyDesignation(), mode: 'SELF' } }), onChange: noop, errors: {} })))
    expect(screen.getByTestId('place-fields').getAttribute('data-prefix')).toBe('recipient.place')
  })

  const review = (submitError: unknown, onEdit = vi.fn()) => {
    const d = draft({ designation: { ...emptyDesignation(), mode: 'EXTERNAL' } })
    d.recipient = { ...d.recipient, firstName: 'Bob', lastName: 'Kamga', email: 'bob@mail.cm', phone: '699000111', place: { ...d.recipient.place, street: 'Rue 1' } }
    render(wrap(createElement(ReviewStep, { draft: d, onChange: vi.fn(), route: null, errors: {}, onEdit, submitting: false, submitError, onSubmit: vi.fn() })))
    return onEdit
  }

  it('le récapitulatif nomme le mode et les contacts retenus', () => {
    review(undefined)
    expect(screen.getByTestId('review-recipient-mode').textContent).toBe('Une personne sans compte')
    expect(screen.getByText('Bob Kamga')).toBeTruthy()
    expect(screen.getByText(/\+237699000111 · bob@mail\.cm/)).toBeTruthy()
  })

  it.each([
    ['RECIPIENT_ACCOUNT_REQUIRED', /Choisissez le compte TiiBnTick du destinataire/],
    ['RECIPIENT_ACCOUNT_UNKNOWN', /Ce compte TiiBnTick n’existe pas/],
    ['RECIPIENT_IS_SENDER', /Le destinataire est vous-même/],
    ['RECIPIENT_CONTACT_REQUIRED', /au moins un e-mail ou un téléphone/],
    ['RECIPIENT_CONTACT_INVALID', /pas valide/],
    ['REVEAL_AT_IN_THE_PAST', /dans le futur/],
    ['RECIPIENT_MODE_UNKNOWN', /pas reconnu/],
  ])('refus %s : phrase traduite et bouton « Corriger le destinataire »', (code, re) => {
    const onEdit = review(httpError(400, code))
    expect(screen.getByTestId('review-submit-error').textContent).toMatch(re)
    fireEvent.click(screen.getByRole('button', { name: 'Corriger le destinataire' }))
    expect(onEdit).toHaveBeenCalledWith('recipient')
  })

  it('un refus sans code connu garde le message du serveur, sans bouton de correction', () => {
    review(Object.assign(new Error('x'), { response: { status: 500, data: { message: 'Panne interne' } } }))
    expect(screen.getByTestId('review-submit-error').textContent).toBe('Panne interne')
    expect(screen.queryByRole('button', { name: 'Corriger le destinataire' })).toBeNull()
  })
})

describe('codes de remise de l’expéditeur : qui peut les lire', () => {
  const need = { id: 'N1', announcementId: 'A1', status: 'ASSIGNED' }
  const card = () => render(wrap(createElement(HandoverCodesCard, { announcementId: 'A1', userId: 'me' })))

  it('le propriétaire détient le code de livraison : les deux codes s’affichent', async () => {
    needs.cachedNeedsOf.mockResolvedValue([need])
    needs.getHandoverCodes.mockResolvedValue({ pickupCode: '111111', deliveryCode: '222222', deliveryCodeHolder: 'OWNER', recipientMode: 'SELF' })
    card()
    await settle()
    expect(screen.getByTestId('handover-codes').textContent).toMatch(/111111/)
    expect(screen.getByTestId('handover-codes').textContent).toMatch(/222222/)
    expect(screen.queryByTestId('handover-recipient-holds')).toBeNull()
  })

  it('le destinataire détient le code : il n’est PAS affiché (même s’il traînait dans la réponse), le renvoi est proposé', async () => {
    needs.cachedNeedsOf.mockResolvedValue([need])
    needs.getHandoverCodes.mockResolvedValue({ pickupCode: '111111', deliveryCode: '222222', deliveryCodeHolder: 'RECIPIENT', recipientMode: 'ACCOUNT' })
    card()
    await settle()
    const box = screen.getByTestId('handover-codes')
    expect(box.textContent).toMatch(/111111/)
    expect(box.textContent).not.toMatch(/222222/)
    expect(within(box).getByTestId('handover-recipient-holds').textContent).toMatch(/Le destinataire seul détient le code de livraison/)
  })

  it('titulaire absent ou inconnu : jamais de code de livraison', async () => {
    needs.cachedNeedsOf.mockResolvedValue([need])
    needs.getHandoverCodes.mockResolvedValue({ pickupCode: '111111', deliveryCode: '222222' })
    card()
    await settle()
    expect(screen.getByTestId('handover-codes').textContent).not.toMatch(/222222/)
  })

  it('renvoyer le code : bouton occupé, un seul appel, confirmation dite ; sans code lisible la carte reste vide', async () => {
    needs.cachedNeedsOf.mockResolvedValue([need])
    needs.getHandoverCodes.mockResolvedValue({ deliveryCodeHolder: 'RECIPIENT', recipientMode: 'EXTERNAL' })
    let finish!: () => void
    recipient.resendDeliveryCode.mockReturnValue(new Promise<void>((r) => { finish = r }))
    card()
    await settle()
    const button = screen.getByTestId('handover-resend') as HTMLButtonElement
    fireEvent.click(button)
    fireEvent.click(button)
    await settle()
    expect(recipient.resendDeliveryCode).toHaveBeenCalledTimes(1)
    expect(recipient.resendDeliveryCode).toHaveBeenCalledWith('N1')
    await act(async () => { finish() })
    expect(screen.getByTestId('handover-resent').textContent).toMatch(/renvoyé au destinataire/)
  })

  it('renvoi refusé : l’erreur se lit sous le bouton, aucun rejeu', async () => {
    needs.cachedNeedsOf.mockResolvedValue([need])
    needs.getHandoverCodes.mockResolvedValue({ deliveryCodeHolder: 'RECIPIENT' })
    recipient.resendDeliveryCode.mockRejectedValue(httpError(403))
    card()
    await settle()
    fireEvent.click(screen.getByTestId('handover-resend'))
    await settle()
    expect(screen.getByTestId('handover-resend-failure').textContent).toMatch(/pas le droit/)
    expect(recipient.resendDeliveryCode).toHaveBeenCalledTimes(1)
  })
})

describe('colis à recevoir : fiche de détail', () => {
  const item = (over: Record<string, unknown> = {}) => ({
    deliveryId: 'I1', needId: 'N-I1', state: 'ON_THE_WAY', title: 'Colis I1', trackingCode: 'TNT-I1', arrival: { type: 'RELAY_POINT', label: 'Chez Awa' },
    expectedAt: '2026-12-30T10:00:00Z', ownerName: 'Marc Expéditeur', deliveryCode: 'TO_EXPECT', ...over,
  })
  const list = (items: unknown[]) => normalizeIncomingPage({ items, page: 0, size: 20, hasMore: false }, { page: 0, size: 20 })

  it('liste → détail : état, avancement, arrivée, code à attendre dans la messagerie — jamais un code', async () => {
    codes.listIncomingParcels.mockResolvedValue(list([item()]))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getByTestId('incoming-detail-open'))
    const detail = screen.getByTestId('incoming-detail')
    expect(within(detail).getByRole('heading', { name: 'Colis I1' })).toBeTruthy()
    expect(within(detail).getAllByText('En route').length).toBeGreaterThan(0)
    expect(within(detail).getByRole('list', { name: 'Avancement du colis' }).querySelector('[aria-current="step"]')?.textContent).toBe('En route')
    expect(within(detail).getByText(/Chez Awa/)).toBeTruthy()
    expect(within(detail).getByTestId('incoming-detail-code-hint').textContent).toMatch(/messagerie du colis/)
    expect(detail.textContent).not.toMatch(/\d{6}/)
  })

  it('code utilisé : dit ; étape inconnue : pas d’avancement inventé', async () => {
    codes.listIncomingParcels.mockResolvedValue(list([item({ state: 'DELIVERED', deliveryCode: 'USED' }), item({ deliveryId: 'I2', state: 'TELEPORTED', deliveryCode: null })]))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getAllByTestId('incoming-detail-open')[0])
    expect(screen.getByText(/Le code a servi/)).toBeTruthy()
    fireEvent.click(screen.getByTestId('incoming-detail-close'))
    await settle()
    fireEvent.click(screen.getAllByTestId('incoming-detail-open')[1])
    expect(screen.queryByRole('list', { name: 'Avancement du colis' })).toBeNull()
  })

  it('depuis la fiche, la messagerie du colis s’ouvre sur le bon colis', async () => {
    codes.listIncomingParcels.mockResolvedValue(list([item()]))
    codes.getParcelParties.mockResolvedValue({ deliveryId: 'I1', needId: 'N-I1', status: 'IN_TRANSIT', myRoles: ['RECIPIENT'], others: [{ key: 'u-c', role: 'FREELANCER', name: 'Jo Kamga' }] })
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getByTestId('incoming-detail-open'))
    fireEvent.click(screen.getByTestId('incoming-detail-chat'))
    await settle()
    expect(screen.queryByTestId('incoming-detail')).toBeNull()
    expect(codes.getParcelParties).toHaveBeenCalledWith('I1')
    expect(screen.getByRole('button', { name: /Jo Kamga/ })).toBeTruthy()
  })
})
