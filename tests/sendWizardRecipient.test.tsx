// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SendParcelWizard } from '@/components/send/SendParcelWizard'
import { I18nProvider } from '@/context/I18nContext'
import en from '@/locales/en.json'
import fr from '@/locales/fr.json'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }

const submit = vi.hoisted(() => ({ submitParcel: vi.fn() }))
const recipient = vi.hoisted(() => ({ searchRecipientAccount: vi.fn() }))
vi.mock('@/lib/send/submit', async (orig) => ({ ...(await orig<typeof import('@/lib/send/submit')>()), submitParcel: submit.submitParcel }))
vi.mock('@/services/recipientService', () => recipient)
vi.mock('@/services/routing', () => ({ getRoute: vi.fn().mockResolvedValue(null) }))
vi.mock('@/services/relayDirectoryService', () => ({ listRelayChoicesNear: vi.fn().mockResolvedValue([]), listRelayChoices: vi.fn().mockResolvedValue([]), hasRoom: () => true }))
vi.mock('@/services/contactsService', () => ({ listContacts: vi.fn().mockResolvedValue([]) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => '/send-parcel', useSearchParams: () => new URLSearchParams('mode=go') }))
vi.mock('next/link', async () => {
  const React = await import('react')
  return { default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement('a', { href }, children) }
})
vi.mock('@/components/shell/FocusShell', async () => {
  const React = await import('react')
  return { FocusShell: ({ children }: { children: React.ReactNode }) => React.createElement('main', null, children) }
})
vi.mock('@/components/send/SignaturePad', () => ({ SignaturePad: () => null }))
vi.mock('@/components/send/ContactPicker', () => ({ ContactPicker: () => null }))
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ loading: false, user: { id: 'u-me', clientId: 'c1', userType: 'CLIENT', firstName: 'Ada', lastName: 'Lovelace', phone: '677123456', email: 'ada@mail.cm', street: 'Rue 1' } }),
}))
// Les propositions de rue (Core, carte) sont testées ailleurs : un faux champ pose l'adresse du destinataire.
vi.mock('@/components/send/PlaceFields', async () => {
  const React = await import('react')
  return {
    PlaceFields: ({ place, onChange, prefix }: { place: Record<string, unknown>; onChange: (p: Record<string, unknown>) => void; prefix: string }) =>
      React.createElement('button', { type: 'button', 'data-testid': `fake-place-${prefix}`, onClick: () => onChange({ ...place, street: 'Carrefour Bastos', latitude: 3.9, longitude: 11.5 }) }, 'place'),
  }
})

const wrap = (lang: 'fr' | 'en' = 'fr') =>
  createElement(I18nProvider, { initialLanguage: lang, initialBundle: (lang === 'fr' ? fr : en) as any } as any, createElement(SendParcelWizard))
const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
const next = async () => { fireEvent.click(screen.getByRole('button', { name: /Continuer|Continue/ })); await settle() }
const field = (re: RegExp) => screen.getByLabelText(re) as HTMLInputElement

beforeEach(() => {
  submit.submitParcel.mockReset()
  recipient.searchRecipientAccount.mockReset()
  window.localStorage.clear()
})
afterEach(cleanup)
beforeEach(() => { Element.prototype.scrollIntoView = vi.fn() })

/** Arrive à l'étape « destinataire » : le mode Go est présélectionné par l'adresse, l'expéditeur vient du compte. */
async function toRecipientStep(lang: 'fr' | 'en' = 'fr') {
  render(wrap(lang))
  await settle()
  await next() // expéditeur → destinataire
}

describe('envoi Go : l’étape du destinataire', () => {
  it('sans mode choisi, on ne passe pas : le mode est signalé', async () => {
    await toRecipientStep()
    expect(screen.getByRole('radiogroup', { name: 'Qui reçoit le colis ?' })).toBeTruthy()
    await next()
    expect(screen.getByRole('radiogroup', { name: 'Qui reçoit le colis ?' })).toBeTruthy() // toujours là : l'étape n'a pas avancé
    expect(screen.getByText('Ce champ est obligatoire.')).toBeTruthy()
  })

  it('« Une personne sans compte » : prénom, nom et un contact exigés avant de continuer', async () => {
    await toRecipientStep()
    fireEvent.click(screen.getByTestId('recipient-mode-EXTERNAL'))
    fireEvent.click(screen.getByTestId('fake-place-recipient.place'))
    await next()
    expect(screen.getAllByText('Ce champ est obligatoire.').length).toBe(2)
    expect(screen.getByText('Indiquez au moins un e-mail ou un téléphone.')).toBeTruthy()
    fireEvent.change(field(/^Prénom/), { target: { value: 'Bob' } })
    fireEvent.change(field(/^Nom/), { target: { value: 'Kamga' } })
    fireEvent.change(field(/^E-mail/), { target: { value: 'pas-un-mail' } })
    await next()
    expect(screen.getByText('Adresse e-mail invalide.')).toBeTruthy()
    fireEvent.change(field(/^E-mail/), { target: { value: 'bob@mail.cm' } })
    await next()
    expect(screen.getByLabelText(/Que contient le colis/)).toBeTruthy() // étape suivante : le colis
  })

  it('compte TiiBnTick : il faut choisir un compte trouvé par la recherche', async () => {
    recipient.searchRecipientAccount.mockResolvedValue({ found: true, you: false, account: { userId: 'u-awa', displayName: 'Awa M.' } })
    await toRecipientStep()
    fireEvent.click(screen.getByTestId('recipient-mode-ACCOUNT'))
    fireEvent.click(screen.getByTestId('fake-place-recipient.place'))
    await next()
    expect(screen.getByText('Choisissez le compte du destinataire avec la recherche.')).toBeTruthy()
    fireEvent.change(screen.getByTestId('recipient-account-query'), { target: { value: 'awa@mail.cm' } })
    fireEvent.click(screen.getByTestId('recipient-account-search'))
    await settle()
    fireEvent.click(screen.getByTestId('recipient-account-pick'))
    await next()
    expect(screen.getByLabelText(/Que contient le colis/)).toBeTruthy()
  })

  it('surprise : une date de révélation passée est refusée', async () => {
    await toRecipientStep()
    fireEvent.click(screen.getByTestId('recipient-mode-SURPRISE_DISCREET'))
    fireEvent.click(screen.getByTestId('fake-place-recipient.place'))
    fireEvent.change(screen.getByTestId('recipient-reveal-at'), { target: { value: '2020-01-01T09:00' } })
    await next()
    expect(screen.getByText('La date de révélation doit être dans le futur.')).toBeTruthy()
  })
})

describe('envoi Go : du formulaire au Core', () => {
  async function fillParcelAndReview() {
    fireEvent.change(field(/^Que contient le colis/), { target: { value: 'Ordinateur' } })
    fireEvent.change(field(/^Poids/), { target: { value: '2,5' } })
    await next()
  }

  it('« Moi-même » : le parcours va jusqu’à l’envoi, et le brouillon porte le mode, sans nom ni téléphone exigés', async () => {
    submit.submitParcel.mockResolvedValue({ mode: 'go', needId: 'N1', announcementId: 'A1', trackingCode: 'TNT-1' })
    await toRecipientStep()
    fireEvent.click(screen.getByTestId('recipient-mode-SELF'))
    fireEvent.click(screen.getByTestId('fake-place-recipient.place'))
    await next()
    await fillParcelAndReview()
    expect(screen.getByTestId('review-recipient-mode').textContent).toBe('Moi-même')
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le colis' }))
    await settle()
    expect(submit.submitParcel).toHaveBeenCalledTimes(1)
    const [draft] = submit.submitParcel.mock.calls[0]
    expect(draft.mode).toBe('go')
    expect(draft.designation).toMatchObject({ mode: 'SELF', language: 'fr' })
    expect(draft.recipient.place).toMatchObject({ street: 'Carrefour Bastos', latitude: 3.9, longitude: 11.5 })
  })

  it('refus du Core par code : la phrase est dite, « Corriger le destinataire » ramène à l’étape, les saisies restent, un seul envoi', async () => {
    submit.submitParcel.mockRejectedValue(Object.assign(new Error('x'), { response: { status: 400, data: { code: 'RECIPIENT_ACCOUNT_UNKNOWN' } } }))
    await toRecipientStep()
    fireEvent.click(screen.getByTestId('recipient-mode-NO_CONTACT'))
    fireEvent.click(screen.getByTestId('fake-place-recipient.place'))
    await next()
    await fillParcelAndReview()
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le colis' }))
    await settle()
    expect(screen.getByTestId('review-submit-error').textContent).toMatch(/Ce compte TiiBnTick n’existe pas/)
    expect(submit.submitParcel).toHaveBeenCalledTimes(1) // jamais rejoué tout seul
    fireEvent.click(screen.getByRole('button', { name: 'Corriger le destinataire' }))
    await settle()
    expect(screen.getByTestId('recipient-mode-NO_CONTACT').getAttribute('aria-checked')).toBe('true')
  })

  it('un brouillon d’avant les modes (sans désignation) se rouvre sans casser', async () => {
    const old = { draft: { mode: 'go', sender: { firstName: 'Ada', lastName: 'L', phone: '677123456', email: '', place: { country: 'cameroun', region: 'centre', city: 'Yaoundé', district: '', street: 'Rue 1', landmark: '' } }, recipient: { firstName: 'Bob', lastName: 'K', phone: '699000111', email: '', place: { country: 'cameroun', region: 'centre', city: 'Yaoundé', district: '', street: 'Rue 2', landmark: '' } }, parcel: { designation: 'X', description: '', weightKg: '1', lengthCm: '', widthCm: '', heightCm: '', fragile: false, perishable: false, photo: null, vehicles: [] }, payment: 'cash', signature: null }, step: 'recipient' }
    window.localStorage.setItem('tnt.go.send.draft.v2.u-me', JSON.stringify(old))
    render(wrap())
    await settle()
    expect(screen.getByRole('radiogroup', { name: 'Qui reçoit le colis ?' })).toBeTruthy()
    expect(within(screen.getByRole('radiogroup', { name: 'Qui reçoit le colis ?' })).getAllByRole('radio').every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true)
  })

  it('en anglais, la langue des messages au destinataire est proposée en anglais par défaut', async () => {
    submit.submitParcel.mockResolvedValue({ mode: 'go', needId: 'N1' })
    await toRecipientStep('en')
    fireEvent.click(screen.getByTestId('recipient-mode-EXTERNAL'))
    expect((screen.getByTestId('recipient-language') as HTMLSelectElement).value).toBe('en')
  })
})
