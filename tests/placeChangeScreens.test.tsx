// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PlaceChangeInbox } from '@/components/freelancer/PlaceChangeInbox'
import { PlaceChangePanel } from '@/components/destination/PlaceChangePanel'
import { RecipientChangePanel } from '@/components/destination/RecipientChangePanel'
import { I18nProvider } from '@/context/I18nContext'
import { announceNewNotifications } from '@/lib/inboxEvents'
import en from '@/locales/en.json'
import fr from '@/locales/fr.json'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const place = vi.hoisted(() => ({ quotePlaceChange: vi.fn(), requestPlaceChange: vi.fn(), listPlaceChanges: vi.fn(), cancelPlaceChange: vi.fn(), listPendingPlaceChanges: vi.fn(), respondPlaceChange: vi.fn() }))
const recipient = vi.hoisted(() => ({ searchRecipientAccount: vi.fn(), getRecipientChangeQuote: vi.fn(), changeRecipient: vi.fn(), listRecipientChanges: vi.fn(), resendDeliveryCode: vi.fn() }))
vi.mock('@/services/placeChangeService', () => place)
vi.mock('@/services/recipientService', () => recipient)

// La saisie de rue (propositions du Core, carte) est testée ailleurs : ici un faux champ pose une adresse avec ou sans coordonnées.
vi.mock('@/components/send/PlaceFields', async () => {
  const React = await import('react')
  return {
    PlaceFields: ({ place: p, onChange }: { place: Record<string, unknown>; onChange: (v: Record<string, unknown>) => void }) =>
      React.createElement('div', null,
        React.createElement('button', { type: 'button', 'data-testid': 'fake-pick-street', onClick: () => onChange({ ...p, street: 'Rue 1.234', latitude: 3.8667, longitude: 11.5167 }) }, 'pick'),
        React.createElement('button', { type: 'button', 'data-testid': 'fake-pick-other', onClick: () => onChange({ ...p, street: 'Rue 2.000', latitude: 4.05, longitude: 9.7 }) }, 'other'),
        React.createElement('button', { type: 'button', 'data-testid': 'fake-type-street', onClick: () => onChange({ ...p, street: 'Rue sans carte', latitude: undefined, longitude: undefined }) }, 'type')),
  }
})
vi.mock('@/components/client/RelayDestinationPicker', async () => {
  const React = await import('react')
  return { RelayDestinationPicker: ({ onChange }: { onChange: (id: string | undefined) => void }) => React.createElement('button', { type: 'button', 'data-testid': 'fake-pick-relay', onClick: () => onChange('rp-1') }, 'relay') }
})

const wrap = (el: React.ReactElement, lang: 'fr' | 'en' = 'fr') =>
  createElement(I18nProvider, { initialLanguage: lang, initialBundle: (lang === 'fr' ? fr : en) as any } as any, el)
const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
const httpError = (status: number, code?: string) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data: code ? { status, code } : { status } } })
const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString()

const change = (over: Record<string, unknown> = {}) => ({
  id: 'R1', needId: 'N1', kind: 'ADDRESS', placeLabel: 'Rue X, Douala', phase: 'AFTER_PICKUP', extraKm: 4.2, roadFactor: 1.3, feeAmount: 1200, feeCurrency: 'XAF',
  breakdown: '4,2 km en plus × 1,3 = 1 200 XAF', status: 'PENDING', requestedAt: '2026-12-25T10:00:00Z', expiresAt: inMinutes(20), decidedAt: null, ...over,
})
const quote = (over: Record<string, unknown> = {}) => ({
  kind: 'ADDRESS', phase: 'AFTER_PICKUP', place: 'Rue 1.234, Yaoundé', extraKm: 4.2, roadFactor: 1.3, feeAmount: 1200, feeCurrency: 'XAF',
  breakdown: '4,2 km en plus × 1,3 = 1 200 XAF', answerMinutes: 30, supplementRequired: true, ...over,
})

beforeEach(() => {
  for (const f of [...Object.values(place), ...Object.values(recipient)]) f.mockReset()
  place.listPlaceChanges.mockResolvedValue([])
  recipient.listRecipientChanges.mockResolvedValue([])
})
afterEach(cleanup)

const panel = (lang: 'fr' | 'en' = 'fr', courierElected = true, onChanged?: () => void) => render(wrap(createElement(PlaceChangePanel, { needId: 'N1', courierElected, onChanged }), lang))
const t = (key: string) => (fr.go as Record<string, string>)[key]

describe('changement de lieu (expéditeur) : devis puis demande', () => {
  it('sans livreur élu : explication, aucun appel', async () => {
    panel('fr', false)
    await settle()
    expect(screen.getByTestId('place-no-courier').textContent).toMatch(/Aucun livreur élu pour l’instant/)
    expect(place.listPlaceChanges).not.toHaveBeenCalled()
    expect(place.quotePlaceChange).not.toHaveBeenCalled()
  })

  it('devis après la collecte : kilomètres en plus, état de la route, frais, phrase du Core, délai ; la demande exige l’accord du supplément', async () => {
    place.quotePlaceChange.mockResolvedValue(quote())
    place.requestPlaceChange.mockResolvedValue({ requestId: 'R1', status: 'PENDING', expiresAt: inMinutes(30), quote: quote() })
    const changed = vi.fn()
    panel('fr', true, changed)
    await settle()
    fireEvent.click(screen.getByTestId('fake-pick-street'))
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    expect(place.quotePlaceChange).toHaveBeenCalledTimes(1)
    expect(place.quotePlaceChange.mock.calls[0][0]).toBe('N1')
    expect(place.quotePlaceChange.mock.calls[0][1]).toMatchObject({ type: 'address', place: { street: 'Rue 1.234', latitude: 3.8667, longitude: 11.5167 } })
    expect(screen.getByTestId('place-quote-km').textContent).toBe('4,2 km')
    expect(screen.getByTestId('place-quote-road').textContent).toBe('× 1,3')
    expect(screen.getByTestId('place-quote-fee').textContent).toMatch(/Supplément 1\s?200 XAF/)
    expect(screen.getByTestId('place-quote-breakdown').textContent).toBe('4,2 km en plus × 1,3 = 1 200 XAF')
    expect(screen.getByText('Après la collecte')).toBeTruthy()
    const send = screen.getByTestId('place-send') as HTMLButtonElement
    expect(send.disabled).toBe(true)
    fireEvent.click(within(screen.getByTestId('place-accept-fee').closest('label')!).getByRole('checkbox'))
    expect(send.disabled).toBe(false)
    fireEvent.click(send)
    await settle()
    expect(place.requestPlaceChange).toHaveBeenCalledTimes(1)
    expect(place.requestPlaceChange.mock.calls[0][2]).toBe(true)
    expect(screen.getByText('Demande envoyée', { selector: 'p' })).toBeTruthy()
    expect(place.listPlaceChanges).toHaveBeenCalledTimes(2) // l'historique est relu après l'écriture
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('avant la collecte : gratuit, ni kilomètres ni route inventés, aucune case à cocher, acceptSupplement faux', async () => {
    place.quotePlaceChange.mockResolvedValue(quote({ phase: 'BEFORE_PICKUP', extraKm: null, roadFactor: null, feeAmount: 0, supplementRequired: false, breakdown: 'Avant la collecte : gratuit' }))
    place.requestPlaceChange.mockResolvedValue({ requestId: 'R2', status: 'PENDING', expiresAt: inMinutes(30), quote: quote() })
    panel()
    await settle()
    fireEvent.click(screen.getByTestId('place-kind-relay'))
    fireEvent.click(screen.getByTestId('fake-pick-relay'))
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    expect(place.quotePlaceChange.mock.calls[0][1]).toEqual({ type: 'relay', relayId: 'rp-1' })
    expect(screen.getByTestId('place-quote-fee').textContent).toBe('Gratuit')
    expect(screen.getByTestId('place-quote-km').textContent).toBe('—')
    expect(screen.getByTestId('place-quote-road').textContent).toBe('—')
    expect(screen.queryByTestId('place-accept-fee')).toBeNull()
    fireEvent.click(screen.getByTestId('place-send'))
    await settle()
    expect(place.requestPlaceChange).toHaveBeenCalledWith('N1', { type: 'relay', relayId: 'rp-1' }, false)
  })

  it('une adresse sans coordonnées est refusée avant tout appel, avec la raison', async () => {
    panel()
    await settle()
    fireEvent.click(screen.getByTestId('fake-type-street'))
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    expect(place.quotePlaceChange).not.toHaveBeenCalled()
    expect(screen.getByTestId('place-problem').textContent).toMatch(/n’a pas de coordonnées/)
  })

  it('changer le lieu après le devis efface le devis et l’accord du supplément', async () => {
    place.quotePlaceChange.mockResolvedValue(quote())
    panel()
    await settle()
    fireEvent.click(screen.getByTestId('fake-pick-street'))
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    fireEvent.click(within(screen.getByTestId('place-accept-fee').closest('label')!).getByRole('checkbox'))
    expect(screen.getByTestId('place-quote')).toBeTruthy()
    fireEvent.click(screen.getByTestId('fake-pick-other'))
    await settle()
    expect(screen.queryByTestId('place-quote')).toBeNull()
    expect(screen.queryByTestId('place-send')).toBeNull()
  })
})

describe('changement de lieu (expéditeur) : refus du Core', () => {
  it('503 ROUTE_UNAVAILABLE : aucun montant deviné, message clair, la saisie reste, « Réessayer » relance UNE fois', async () => {
    place.quotePlaceChange.mockRejectedValueOnce(httpError(503, 'ROUTE_UNAVAILABLE')).mockResolvedValueOnce(quote())
    panel()
    await settle()
    fireEvent.click(screen.getByTestId('fake-pick-street'))
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    const failure = screen.getByTestId('place-quote-failure')
    expect(failure.textContent).toMatch(/calcul de l’itinéraire est indisponible/)
    expect(failure.textContent).toMatch(/Aucun montant n’est deviné/)
    expect(screen.queryByTestId('place-quote')).toBeNull()
    expect(screen.getByTestId('place-coordinates-state').textContent).toMatch(/repérée sur la carte/) // la saisie est conservée
    expect(place.quotePlaceChange).toHaveBeenCalledTimes(1) // pas de rejeu automatique
    fireEvent.click(within(failure).getByRole('button', { name: /Réessayer/ }))
    await settle()
    expect(place.quotePlaceChange).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('place-quote')).toBeTruthy()
  })

  it('409 SUPPLEMENT_NOT_ACCEPTED à l’envoi : message dans le panneau, devis et accord conservés, pas de rejeu', async () => {
    place.quotePlaceChange.mockResolvedValue(quote())
    place.requestPlaceChange.mockRejectedValue(httpError(409, 'SUPPLEMENT_NOT_ACCEPTED'))
    panel()
    await settle()
    fireEvent.click(screen.getByTestId('fake-pick-street'))
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    fireEvent.click(within(screen.getByTestId('place-accept-fee').closest('label')!).getByRole('checkbox'))
    fireEvent.click(screen.getByTestId('place-send'))
    await settle()
    expect(screen.getByTestId('place-send-failure').textContent).toMatch(/coûte un supplément/)
    expect(screen.getByTestId('place-quote')).toBeTruthy()
    expect((within(screen.getByTestId('place-accept-fee').closest('label')!).getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
    expect(place.requestPlaceChange).toHaveBeenCalledTimes(1)
  })

  it('409 DESTINATION_CHANGE_PENDING : le message est dit et l’historique relu pour montrer la demande déjà ouverte', async () => {
    place.quotePlaceChange.mockResolvedValue(quote())
    place.requestPlaceChange.mockRejectedValue(httpError(409, 'DESTINATION_CHANGE_PENDING'))
    panel()
    await settle()
    fireEvent.click(screen.getByTestId('fake-pick-street'))
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    fireEvent.click(within(screen.getByTestId('place-accept-fee').closest('label')!).getByRole('checkbox'))
    place.listPlaceChanges.mockResolvedValue([change()])
    fireEvent.click(screen.getByTestId('place-send'))
    await settle()
    expect(place.listPlaceChanges).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('place-pending')).toBeTruthy()
  })

  it('devis : 409 NO_COURIER_YET et 422 PLACE_WITHOUT_COORDINATES ont chacun leur phrase', async () => {
    place.quotePlaceChange.mockRejectedValueOnce(httpError(409, 'NO_COURIER_YET')).mockRejectedValueOnce(httpError(422, 'PLACE_WITHOUT_COORDINATES'))
    panel()
    await settle()
    fireEvent.click(screen.getByTestId('fake-pick-street'))
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    expect(screen.getByTestId('place-quote-failure').textContent).toMatch(/Aucun livreur n’est encore élu/)
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    expect(screen.getByTestId('place-quote-failure').textContent).toMatch(/n’a pas de coordonnées/)
  })

  it('bouton occupé pendant l’envoi : un double clic ne crée qu’une demande', async () => {
    place.quotePlaceChange.mockResolvedValue(quote({ supplementRequired: false, feeAmount: 0 }))
    let finish!: (v: unknown) => void
    place.requestPlaceChange.mockReturnValue(new Promise((r) => { finish = r }))
    panel()
    await settle()
    fireEvent.click(screen.getByTestId('fake-pick-street'))
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    const send = screen.getByTestId('place-send') as HTMLButtonElement
    fireEvent.click(send)
    fireEvent.click(send)
    await settle()
    expect(place.requestPlaceChange).toHaveBeenCalledTimes(1)
    expect(send.disabled).toBe(true)
    await act(async () => { finish({ requestId: 'R1', status: 'PENDING', expiresAt: inMinutes(30), quote: quote() }) })
  })
})

describe('changement de lieu (expéditeur) : historique, états, annulation', () => {
  it('les cinq états de demande sont lisibles ; une ligne « en attente » dont l’échéance est passée n’est plus annulable', async () => {
    place.listPlaceChanges.mockResolvedValue([
      change({ id: 'a', status: 'PENDING' }),
      change({ id: 'b', status: 'ACCEPTED' }),
      change({ id: 'c', status: 'REFUSED' }),
      change({ id: 'd', status: 'EXPIRED' }),
      change({ id: 'e', status: 'CANCELLED' }),
      change({ id: 'f', status: 'PENDING', expiresAt: new Date(Date.now() - 60_000).toISOString() }),
    ])
    panel()
    await settle()
    const lines = screen.getAllByTestId('place-history-line')
    const text = (i: number) => lines[i].textContent ?? ''
    expect(text(0)).toMatch(/En attente du livreur/)
    expect(text(1)).toMatch(/Acceptée/)
    expect(text(2)).toMatch(/Refusée/)
    expect(text(3)).toMatch(/Expirée/)
    expect(text(4)).toMatch(/Annulée/)
    expect(text(5)).toMatch(/Délai écoulé/)
    expect(within(lines[0]).getByTestId('place-cancel-open')).toBeTruthy()
    expect(within(lines[5]).queryByTestId('place-cancel-open')).toBeNull()
    expect(within(lines[0]).getByText(/Il reste (19|20|21) minutes au livreur pour répondre/)).toBeTruthy()
  })

  it('une demande en attente masque le formulaire et annonce le délai', async () => {
    place.listPlaceChanges.mockResolvedValue([change()])
    panel()
    await settle()
    expect(screen.getByTestId('place-pending').textContent).toMatch(/Rue X, Douala/)
    expect(screen.queryByTestId('place-quote-ask')).toBeNull()
  })

  it('historique : squelette, erreur avec Réessayer, vide', async () => {
    let resolve!: (v: unknown) => void
    place.listPlaceChanges.mockReturnValueOnce(new Promise((r) => { resolve = r }))
    panel()
    expect(screen.getAllByRole('status').some((e) => e.getAttribute('aria-busy') === 'true')).toBe(true)
    await act(async () => { resolve([]) })
    expect(screen.getByText('Aucune demande')).toBeTruthy()
    cleanup()
    place.listPlaceChanges.mockReset()
    place.listPlaceChanges.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce([change({ status: 'ACCEPTED' })])
    panel()
    await settle()
    expect(screen.getByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }))
    await settle()
    expect(screen.getAllByTestId('place-history-line')).toHaveLength(1)
  })

  it('annuler : confirmation, bouton occupé, puis historique relu', async () => {
    place.listPlaceChanges.mockResolvedValueOnce([change()]).mockResolvedValue([change({ status: 'CANCELLED' })])
    let finish!: (v: unknown) => void
    place.cancelPlaceChange.mockReturnValue(new Promise((r) => { finish = r }))
    const changed = vi.fn()
    panel('fr', true, changed)
    await settle()
    fireEvent.click(screen.getByTestId('place-cancel-open'))
    const confirm = screen.getByTestId('place-cancel-confirm') as HTMLButtonElement
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await settle()
    expect(place.cancelPlaceChange).toHaveBeenCalledTimes(1)
    expect(place.cancelPlaceChange).toHaveBeenCalledWith('R1')
    await act(async () => { finish({}) })
    await settle()
    expect(screen.queryByTestId('place-cancel-confirm')).toBeNull()
    expect(screen.getByText('Annulée')).toBeTruthy()
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('annuler : 409 « déjà close » reste lu dans la fenêtre, la liste est relue, aucun rejeu', async () => {
    place.listPlaceChanges.mockResolvedValue([change()])
    place.cancelPlaceChange.mockRejectedValue(httpError(409, 'DESTINATION_CHANGE_CLOSED'))
    panel()
    await settle()
    fireEvent.click(screen.getByTestId('place-cancel-open'))
    fireEvent.click(screen.getByTestId('place-cancel-confirm'))
    await settle()
    expect(screen.getByTestId('place-cancel-failure').textContent).toMatch(/déjà reçu une réponse ou son délai est écoulé/)
    expect(place.cancelPlaceChange).toHaveBeenCalledTimes(1)
    expect(place.listPlaceChanges).toHaveBeenCalledTimes(2)
  })

  it('en anglais : devis, états et erreurs sont dits en anglais', async () => {
    place.quotePlaceChange.mockRejectedValue(httpError(503, 'ROUTE_UNAVAILABLE'))
    place.listPlaceChanges.mockResolvedValue([change({ status: 'REFUSED' })])
    panel('en')
    await settle()
    expect(screen.getByText('Refused')).toBeTruthy()
    fireEvent.click(screen.getByTestId('fake-pick-street'))
    fireEvent.click(screen.getByTestId('place-quote-ask'))
    await settle()
    expect(screen.getByTestId('place-quote-failure').textContent).toMatch(/Route calculation is unavailable/)
  })
})

describe('boîte du livreur : demandes de changement de lieu', () => {
  const inbox = () => render(wrap(createElement(PlaceChangeInbox)))

  it('squelette, puis demandes avec lieu, supplément, kilomètres et délai restant', async () => {
    let resolve!: (v: unknown) => void
    place.listPendingPlaceChanges.mockReturnValue(new Promise((r) => { resolve = r }))
    inbox()
    expect(screen.getAllByRole('status').some((e) => e.getAttribute('aria-busy') === 'true')).toBe(true)
    await act(async () => { resolve([change(), change({ id: 'R2', placeLabel: 'Relais Akwa', feeAmount: 0, extraKm: null, roadFactor: null, phase: 'BEFORE_PICKUP', expiresAt: inMinutes(3) })]) })
    const cards = screen.getAllByTestId('place-request')
    expect(cards).toHaveLength(2)
    expect(within(cards[0]).getByText('Rue X, Douala')).toBeTruthy()
    expect(within(cards[0]).getByTestId('place-request-fee').textContent).toMatch(/Supplément 1\s?200 XAF/)
    expect(within(cards[0]).getByText('4,2 km')).toBeTruthy()
    expect(within(cards[0]).getByTestId('place-request-left').textContent).toMatch(/Il vous reste (19|20|21) minutes? pour répondre/)
    expect(within(cards[1]).getByTestId('place-request-fee').textContent).toBe('Gratuit')
    expect(within(cards[1]).getByTestId('place-request-left').textContent).toMatch(/3 minutes/)
  })

  it('erreur avec Réessayer, puis vide expliqué', async () => {
    place.listPendingPlaceChanges.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce([])
    inbox()
    await settle()
    expect(screen.getByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }))
    await settle()
    expect(screen.getByText('Aucune demande en attente')).toBeTruthy()
    expect(place.listPendingPlaceChanges).toHaveBeenCalledTimes(2)
  })

  it('accepter : confirmation avec le supplément, bouton occupé, appel unique, résultat dit, liste relue', async () => {
    place.listPendingPlaceChanges.mockResolvedValueOnce([change()]).mockResolvedValue([])
    let finish!: (v: unknown) => void
    place.respondPlaceChange.mockReturnValue(new Promise((r) => { finish = r }))
    inbox()
    await settle()
    fireEvent.click(screen.getByTestId('place-request-accept'))
    expect(screen.getByRole('alertdialog').textContent).toMatch(/Supplément de 1\s?200 XAF enregistré comme dû/)
    const ok = screen.getByTestId('place-answer-confirm') as HTMLButtonElement
    fireEvent.click(ok)
    fireEvent.click(ok)
    await settle()
    expect(place.respondPlaceChange).toHaveBeenCalledTimes(1)
    expect(place.respondPlaceChange).toHaveBeenCalledWith('R1', true)
    await act(async () => { finish({}) })
    await settle()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByText('Changement accepté')).toBeTruthy()
    expect(screen.getByText('Aucune demande en attente')).toBeTruthy()
  })

  it('refuser : appel refuse', async () => {
    place.listPendingPlaceChanges.mockResolvedValue([change()])
    place.respondPlaceChange.mockResolvedValue({})
    inbox()
    await settle()
    fireEvent.click(screen.getByTestId('place-request-refuse'))
    fireEvent.click(screen.getByTestId('place-answer-confirm'))
    await settle()
    expect(place.respondPlaceChange).toHaveBeenCalledWith('R1', false)
    expect(screen.getByText('Changement refusé')).toBeTruthy()
  })

  it('409 déjà close / délai écoulé : lu dans la fenêtre, liste relue, jamais rejoué', async () => {
    place.listPendingPlaceChanges.mockResolvedValue([change()])
    place.respondPlaceChange.mockRejectedValue(httpError(409, 'DESTINATION_CHANGE_CLOSED'))
    inbox()
    await settle()
    fireEvent.click(screen.getByTestId('place-request-accept'))
    fireEvent.click(screen.getByTestId('place-answer-confirm'))
    await settle()
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(screen.getByTestId('place-answer-failure').textContent).toMatch(/déjà reçu une réponse ou son délai est écoulé/)
    expect(place.respondPlaceChange).toHaveBeenCalledTimes(1)
    expect(place.listPendingPlaceChanges).toHaveBeenCalledTimes(2)
  })

  it('403 : seul le livreur élu répond', async () => {
    place.listPendingPlaceChanges.mockResolvedValue([change()])
    place.respondPlaceChange.mockRejectedValue(httpError(403))
    inbox()
    await settle()
    fireEvent.click(screen.getByTestId('place-request-refuse'))
    fireEvent.click(screen.getByTestId('place-answer-confirm'))
    await settle()
    expect(screen.getByTestId('place-answer-failure').textContent).toMatch(/seul le livreur élu répond/)
  })

  it('une demande dont l’échéance est passée ne peut plus recevoir de réponse', async () => {
    place.listPendingPlaceChanges.mockResolvedValue([change({ expiresAt: new Date(Date.now() - 1000).toISOString() })])
    inbox()
    await settle()
    expect((screen.getByTestId('place-request-accept') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('place-request-refuse') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('place-request-left').textContent).toMatch(/Délai écoulé/)
  })

  it('une notification du Core relit la boîte', async () => {
    place.listPendingPlaceChanges.mockResolvedValueOnce([]).mockResolvedValue([change()])
    inbox()
    await settle()
    expect(screen.queryByTestId('place-request')).toBeNull()
    await act(async () => { announceNewNotifications([{ id: 'n1' }]) })
    await settle()
    expect(screen.getAllByTestId('place-request')).toHaveLength(1)
  })
})

describe('changement de destinataire (expéditeur)', () => {
  const recipientPanel = (onChanged?: () => void) => render(wrap(createElement(RecipientChangePanel, { needId: 'N1', onChanged })))
  const acceptBox = () => within(screen.getByTestId('recipient-accept-fee').closest('label')!).getByRole('checkbox') as HTMLInputElement

  it('après la collecte : frais fixe à confirmer ; le changement part avec acceptSupplement et le mode choisi', async () => {
    recipient.getRecipientChangeQuote.mockResolvedValue({ phase: 'AFTER_PICKUP', feeAmount: 500, feeCurrency: 'XAF', supplementRequired: true })
    recipient.changeRecipient.mockResolvedValue({ changeId: 'C1', phase: 'AFTER_PICKUP', feeAmount: 500, feeCurrency: 'XAF', feeStatus: 'DUE', recipientMode: 'SELF' })
    const changed = vi.fn()
    recipientPanel(changed)
    await settle()
    expect(screen.getByTestId('recipient-quote').textContent).toMatch(/coûte 500 XAF de supplément/)
    fireEvent.click(screen.getByTestId('recipient-mode-SELF'))
    const submit = screen.getByTestId('recipient-change-submit') as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.click(acceptBox())
    expect(submit.disabled).toBe(false)
    fireEvent.click(submit)
    await settle()
    expect(recipient.changeRecipient).toHaveBeenCalledWith('N1', { recipientMode: 'SELF', acceptSupplement: true })
    expect(screen.getByText(/Supplément de 500 XAF enregistré comme dû/)).toBeTruthy()
    expect(recipient.listRecipientChanges).toHaveBeenCalledTimes(2)
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('avant la collecte : gratuit, acceptSupplement faux, rien à cocher', async () => {
    recipient.getRecipientChangeQuote.mockResolvedValue({ phase: 'BEFORE_PICKUP', feeAmount: 0, feeCurrency: 'XAF', supplementRequired: false })
    recipient.changeRecipient.mockResolvedValue({ changeId: 'C1', phase: 'BEFORE_PICKUP', feeAmount: 0, feeCurrency: 'XAF', feeStatus: 'NONE', recipientMode: 'EXTERNAL' })
    recipientPanel()
    await settle()
    expect(screen.queryByTestId('recipient-accept-fee')).toBeNull()
    fireEvent.click(screen.getByTestId('recipient-mode-EXTERNAL'))
    fireEvent.click(screen.getByTestId('recipient-change-submit'))
    await settle()
    expect(recipient.changeRecipient).not.toHaveBeenCalled() // prénom, nom et contact manquent : rien ne part
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
    const byLabel = (re: RegExp) => screen.getByLabelText(re) as HTMLInputElement
    fireEvent.change(byLabel(/^Prénom/), { target: { value: 'Bob' } })
    fireEvent.change(byLabel(/^Nom/), { target: { value: 'Kamga' } })
    fireEvent.change(byLabel(/^E-mail/), { target: { value: 'bob@mail.cm' } })
    fireEvent.click(screen.getByTestId('recipient-change-submit'))
    await settle()
    expect(recipient.changeRecipient).toHaveBeenCalledTimes(1)
    expect(recipient.changeRecipient.mock.calls[0][1]).toMatchObject({ recipientMode: 'EXTERNAL', recipientFirstName: 'Bob', recipientLastName: 'Kamga', recipientEmail: 'bob@mail.cm', acceptSupplement: false })
  })

  it('refus du Core par code : phrase dite dans le panneau, saisies conservées, un frais exigible relit le prix, aucun rejeu', async () => {
    recipient.getRecipientChangeQuote.mockResolvedValue({ phase: 'AFTER_PICKUP', feeAmount: 500, feeCurrency: 'XAF', supplementRequired: true })
    recipient.changeRecipient.mockRejectedValueOnce(httpError(409, 'SUPPLEMENT_NOT_ACCEPTED')).mockRejectedValueOnce(httpError(409, 'PARCEL_CLOSED'))
    recipientPanel()
    await settle()
    fireEvent.click(screen.getByTestId('recipient-mode-NO_CONTACT'))
    fireEvent.click(acceptBox())
    fireEvent.click(screen.getByTestId('recipient-change-submit'))
    await settle()
    expect(screen.getByTestId('recipient-change-failure').textContent).toMatch(/coûte un supplément/)
    expect(recipient.getRecipientChangeQuote).toHaveBeenCalledTimes(2) // le prix est relu
    expect(screen.getByTestId('recipient-mode-NO_CONTACT').getAttribute('aria-checked')).toBe('true') // saisie conservée
    expect(recipient.changeRecipient).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByTestId('recipient-change-submit'))
    await settle()
    expect(screen.getByTestId('recipient-change-failure').textContent).toMatch(/déjà livré, annulé ou en échec/)
  })

  it('devis en échec : message et Réessayer ; l’historique montre qui a été remplacé par qui, avec le frais', async () => {
    recipient.getRecipientChangeQuote.mockRejectedValueOnce(httpError(409, 'PARCEL_CLOSED')).mockResolvedValueOnce({ phase: 'BEFORE_PICKUP', feeAmount: 0, feeCurrency: 'XAF', supplementRequired: false })
    recipient.listRecipientChanges.mockResolvedValue([{ id: 'C1', at: '2026-12-25T10:00:00Z', phase: 'AFTER_PICKUP', kind: 'CONTACT', feeAmount: 500, feeCurrency: 'XAF', feeStatus: 'DUE', before: 'mode=ACCOUNT; account=u1; name=Awa M', after: 'mode=EXTERNAL; account=null; name=Bob K' }])
    recipientPanel()
    await settle()
    const failure = screen.getByTestId('recipient-quote-failure')
    expect(failure.textContent).toMatch(/déjà livré, annulé ou en échec/)
    fireEvent.click(within(failure).getByRole('button', { name: /Réessayer/ }))
    await settle()
    expect(screen.getByTestId('recipient-quote').textContent).toMatch(/ne coûte rien/)
    const line = screen.getByTestId('recipient-history-line').textContent ?? ''
    expect(line).toMatch(/De Un compte TiiBnTick · Awa M à Une personne sans compte · Bob K/)
    expect(line).toMatch(/Supplément 500 XAF · à régler/)
  })
})
