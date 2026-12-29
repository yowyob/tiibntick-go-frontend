// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { IncomingParcels } from '@/components/parcel/IncomingParcels'
import { forgetParties } from '@/components/parcel/useParcelParties'
import { I18nProvider } from '@/context/I18nContext'
import { announceNewNotifications } from '@/lib/inboxEvents'
import en from '@/locales/en.json'
import fr from '@/locales/fr.json'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const codes = vi.hoisted(() => ({ listIncomingParcels: vi.fn(), getParcelParties: vi.fn(), sendParcelCode: vi.fn(), forwardParcelCode: vi.fn(), revealParcelCode: vi.fn() }))
const chat = vi.hoisted(() => ({ listParcelMessages: vi.fn(), postParcelMessage: vi.fn(), markParcelRead: vi.fn(), listParcelThreads: vi.fn(), openParcelStream: vi.fn() }))
vi.mock('@/services/parcelCodeService', () => codes)
vi.mock('@/services/parcelChatService', () => chat)
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me', firstName: 'Awa', lastName: 'Dest' } }) }))
vi.mock('@/context/AccountContext', () => ({ useAccount: () => ({ account: { userId: 'me' } }) }))

const wrap = (el: React.ReactElement, lang: 'fr' | 'en' = 'fr') =>
  createElement(I18nProvider, { initialLanguage: lang, initialBundle: (lang === 'fr' ? fr : en) as any } as any, el)
const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }

const item = (id: string, over: Record<string, unknown> = {}) => ({
  deliveryId: id, needId: `N-${id}`, state: 'AT_RELAY', title: `Colis ${id}`, trackingCode: `TNT-${id}`,
  arrival: { type: 'RELAY_POINT', label: 'Chez Awa' }, expectedAt: '2026-12-30T10:00:00Z', ownerName: 'Marc Expéditeur', deliveryCode: 'TO_EXPECT', ...over,
})
const pageOf = (items: unknown[], page = 0, hasMore = false) => ({ items, page, size: 20, hasMore })
const RECIPIENT = { deliveryId: 'I1', needId: 'N-I1', status: 'IN_TRANSIT', myRoles: ['RECIPIENT'], others: [
  { key: 'u-c', role: 'FREELANCER', name: 'Jo Kamga' }, { key: 'rp-1', role: 'RELAY', name: 'Relais Akwa' }, { key: 'u-o', role: 'CLIENT', name: 'Marc Expéditeur' } ] }

import { normalizeIncomingPage } from '@/lib/incomingParcels'
const page = (items: unknown[], p = 0, hasMore = false) => normalizeIncomingPage(pageOf(items, p, hasMore), { page: p, size: 20 })

beforeEach(() => {
  forgetParties()
  for (const f of [...Object.values(codes), ...Object.values(chat)]) f.mockReset()
  chat.listParcelMessages.mockResolvedValue([])
  chat.listParcelThreads.mockResolvedValue([])
  chat.markParcelRead.mockResolvedValue(0)
  chat.openParcelStream.mockReturnValue(() => {})
})
afterEach(() => { cleanup(); window.localStorage.removeItem('token') })

describe('colis à recevoir : les états de la liste', () => {
  it('squelette pendant la première lecture, puis les colis', async () => {
    let resolve!: (v: unknown) => void
    codes.listIncomingParcels.mockReturnValue(new Promise((r) => { resolve = r }))
    render(wrap(createElement(IncomingParcels)))
    expect(screen.getAllByRole('status').some((e) => e.getAttribute('aria-busy') === 'true')).toBe(true)
    expect(screen.queryByTestId('incoming-card')).toBeNull()
    await act(async () => { resolve(page([item('I1')])) })
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(1)
    expect(codes.listIncomingParcels).toHaveBeenCalledWith(0, 20)
  })

  it('erreur avec « Réessayer » : un second essai affiche les colis', async () => {
    codes.listIncomingParcels.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(page([item('I1')]))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.queryByTestId('incoming-card')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }))
    await settle()
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(1)
    expect(codes.listIncomingParcels).toHaveBeenCalledTimes(2)
  })

  it('vide : un texte explique pourquoi et que l’adresse e-mail du compte compte', async () => {
    codes.listIncomingParcels.mockResolvedValue(page([]))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    expect(screen.getByText('Aucun colis à recevoir pour l’instant')).toBeTruthy()
    expect(screen.getByText(/adresse e-mail de votre compte/)).toBeTruthy()
    expect(screen.queryByTestId('incoming-more')).toBeNull()
  })

  it('une carte montre titre, étape lisible, arrivée, date prévue, expéditeur et l’état du code — jamais un code', async () => {
    codes.listIncomingParcels.mockResolvedValue(page([item('I1')]))
    const { container } = render(wrap(createElement(IncomingParcels)))
    await settle()
    const card = within(screen.getByTestId('incoming-card'))
    expect(card.getByRole('heading', { name: 'Colis I1' })).toBeTruthy()
    expect(card.getByText('Au point relais')).toBeTruthy()
    expect(card.getByText(/Point relais/)).toBeTruthy()
    expect(card.getByText(/Chez Awa/)).toBeTruthy()
    expect(card.getByText(/Prévu le 30 déc\. 2026/)).toBeTruthy()
    expect(card.getByText('Envoyé par Marc Expéditeur')).toBeTruthy()
    expect(card.getByText('Code de livraison à attendre')).toBeTruthy()
    expect(card.getByText(/messagerie du colis/)).toBeTruthy()
    expect(container.textContent).not.toMatch(/\d{6}/)
  })

  it('code utilisé, sans objet, étape inconnue, champs absents : rien d’inventé', async () => {
    codes.listIncomingParcels.mockResolvedValue(page([
      item('I1', { state: 'DELIVERED', deliveryCode: 'USED' }),
      item('I2', { state: 'CANCELLED', deliveryCode: 'NOT_NEEDED' }),
      item('I3', { state: 'TELEPORTED', arrival: null, expectedAt: null, ownerName: null, deliveryCode: null, title: '' }),
    ]))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    const cards = screen.getAllByTestId('incoming-card')
    expect(within(cards[0]).getByText('Remis')).toBeTruthy()
    expect(within(cards[0]).getByText('Code de livraison utilisé')).toBeTruthy()
    expect(within(cards[1]).getByText('Annulé')).toBeTruthy()
    expect(within(cards[1]).getByText('Aucun code de livraison nécessaire')).toBeTruthy()
    expect(within(cards[2]).getByText('En cours')).toBeTruthy()
    expect(within(cards[2]).getByRole('heading', { name: 'TNT-I3' })).toBeTruthy()
    expect(within(cards[2]).queryByText(/Prévu le/)).toBeNull()
    expect(within(cards[2]).queryByText(/Envoyé par/)).toBeNull()
    expect(within(cards[2]).queryByText(/Code de livraison/)).toBeNull()
  })

  it('en anglais : mêmes informations, date et textes anglais', async () => {
    codes.listIncomingParcels.mockResolvedValue(page([item('I1', { arrival: { type: 'ADDRESS', label: 'Carrefour X, Bastos' } })]))
    render(wrap(createElement(IncomingParcels), 'en'))
    await settle()
    const card = within(screen.getByTestId('incoming-card'))
    expect(card.getByText('At the relay point')).toBeTruthy()
    expect(card.getByText(/Expected on Dec 30, 2026/)).toBeTruthy()
    expect(card.getByText('Sent by Marc Expéditeur')).toBeTruthy()
    expect(card.getByText('Delivery code to expect')).toBeTruthy()
    expect(card.getByText(/Address/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Open messaging — Colis I1/ })).toBeTruthy()
  })
})

describe('colis à recevoir : pagination', () => {
  it('« Charger plus » suit hasMore (même sur une page courte), ajoute la suite, puis disparaît à la dernière page', async () => {
    codes.listIncomingParcels
      .mockResolvedValueOnce(page([item('I1')], 0, true))
      .mockResolvedValueOnce(page([item('I2'), item('I3')], 1, false))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(1)
    fireEvent.click(screen.getByTestId('incoming-more'))
    await settle()
    expect(codes.listIncomingParcels).toHaveBeenLastCalledWith(1, 20)
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(3)
    expect(screen.queryByTestId('incoming-more')).toBeNull()
  })

  it('un double clic ne charge la page qu’une fois', async () => {
    let resolve!: (v: unknown) => void
    codes.listIncomingParcels.mockResolvedValueOnce(page([item('I1')], 0, true)).mockReturnValueOnce(new Promise((r) => { resolve = r }))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    const more = screen.getByTestId('incoming-more')
    fireEvent.click(more)
    fireEvent.click(more)
    expect(codes.listIncomingParcels).toHaveBeenCalledTimes(2)
    await act(async () => { resolve(page([item('I2')], 1)) })
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(2)
  })

  it('la page suivante échoue : la liste reste, un message propose « Réessayer », rien n’est rejoué tout seul', async () => {
    codes.listIncomingParcels
      .mockResolvedValueOnce(page([item('I1')], 0, true))
      .mockRejectedValueOnce(Object.assign(new Error('x'), { response: { status: 500 } }))
      .mockResolvedValueOnce(page([item('I2')], 1, false))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getByTestId('incoming-more'))
    await settle()
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(1)
    const err = screen.getByTestId('incoming-more-error')
    expect(codes.listIncomingParcels).toHaveBeenCalledTimes(2)
    fireEvent.click(within(err).getByRole('button', { name: 'Réessayer' }))
    await settle()
    expect(codes.listIncomingParcels).toHaveBeenLastCalledWith(1, 20)
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(2)
    expect(screen.queryByTestId('incoming-more-error')).toBeNull()
  })

  it('« Actualiser » repart de la première page ; un colis déjà vu n’apparaît pas deux fois', async () => {
    codes.listIncomingParcels
      .mockResolvedValueOnce(page([item('I1')], 0, true))
      .mockResolvedValueOnce(page([item('I1'), item('I2')], 1, false))
      .mockResolvedValueOnce(page([item('I0'), item('I1')], 0, false))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getByTestId('incoming-more'))
    await settle()
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(2)
    fireEvent.click(screen.getByTestId('incoming-refresh'))
    await settle()
    expect(codes.listIncomingParcels).toHaveBeenLastCalledWith(0, 20)
    expect(screen.getAllByTestId('incoming-card').map((c) => c.getAttribute('data-delivery-id'))).toEqual(['I0', 'I1'])
  })

  it('un rechargement en échec garde les colis affichés et le dit', async () => {
    codes.listIncomingParcels.mockResolvedValueOnce(page([item('I1')])).mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(page([item('I1'), item('I2')]))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getByTestId('incoming-refresh'))
    await settle()
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(1)
    expect(screen.getByText(/rechargement a échoué/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await settle()
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(2)
    expect(screen.queryByText(/rechargement a échoué/)).toBeNull()
  })

  it('une réponse tardive d’une ancienne lecture n’écrase pas la plus récente', async () => {
    let resolveOld!: (v: unknown) => void
    codes.listIncomingParcels
      .mockReturnValueOnce(page([item('I1')], 0, false))
      .mockReturnValueOnce(new Promise((r) => { resolveOld = r }))
      .mockResolvedValueOnce(page([item('NEW')]))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getByTestId('incoming-refresh'))
    await settle()
    // pendant ce rechargement manuel, une notification en lance un autre qui répond plus vite
    await act(async () => { announceNewNotifications([{ id: 'n1' }]) })
    await settle()
    expect(screen.getAllByTestId('incoming-card').map((c) => c.getAttribute('data-delivery-id'))).toEqual(['NEW'])
    await act(async () => { resolveOld(page([item('OLD')])) })
    expect(screen.getAllByTestId('incoming-card').map((c) => c.getAttribute('data-delivery-id'))).toEqual(['NEW'])
  })

  it('une notification du Core relit la première page sans toucher à l’écran de chargement', async () => {
    codes.listIncomingParcels.mockResolvedValueOnce(page([item('I1', { state: 'ON_THE_WAY' })])).mockResolvedValueOnce(page([item('I1', { state: 'AT_RELAY' })]))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    expect(screen.getByText('En route')).toBeTruthy()
    await act(async () => { announceNewNotifications([{ id: 'n1' }]) })
    await settle()
    expect(screen.getByText('Au point relais')).toBeTruthy()
    expect(codes.listIncomingParcels).toHaveBeenCalledTimes(2)
  })

  it('une notification ne retire pas ce que la personne lit quand elle a déjà descendu la liste', async () => {
    codes.listIncomingParcels.mockResolvedValueOnce(page([item('I1')], 0, true)).mockResolvedValueOnce(page([item('I2')], 1, false))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getByTestId('incoming-more'))
    await settle()
    await act(async () => { announceNewNotifications([{ id: 'n1' }]) })
    await settle()
    expect(codes.listIncomingParcels).toHaveBeenCalledTimes(2)
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(2)
  })
})

describe('colis à recevoir : ouvrir la messagerie du colis', () => {
  it('le bouton ouvre la messagerie du colis (id de livraison), le destinataire révèle le code reçu et le transfère', async () => {
    codes.listIncomingParcels.mockResolvedValue(page([item('I1'), item('I2')]))
    codes.getParcelParties.mockResolvedValue(RECIPIENT)
    chat.listParcelMessages.mockResolvedValue([{
      id: 'mc', announcementId: 'I1', senderId: 'u-o', content: '[code]', kind: 'CODE', createdAt: '2026-12-24T10:00:00Z', readAt: null,
      sender: { id: 'u-o', firstName: 'Marc', lastName: 'E', userType: 'CLIENT' },
    }])
    codes.revealParcelCode.mockResolvedValue({ messageId: 'mc', deliveryId: 'I1', kind: 'DELIVERY', state: 'OPEN', code: '112233' })
    codes.forwardParcelCode.mockResolvedValue({ messageId: 'mf', deliveryId: 'I1', with: 'rp-1', kind: 'DELIVERY' })
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir la messagerie — Colis I1/ }))
    await settle()
    expect(codes.getParcelParties).toHaveBeenCalledWith('I1')
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await settle()
    expect(screen.getByRole('dialog').textContent).toContain('112233')
    fireEvent.click(screen.getByRole('button', { name: 'Transférer' }))
    fireEvent.click(screen.getByRole('radio', { name: /Relais Akwa/ }))
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le code' }))
    await settle()
    expect(codes.forwardParcelCode).toHaveBeenCalledTimes(1)
    expect(codes.forwardParcelCode).toHaveBeenCalledWith('mc', { toRelayPointId: 'rp-1', remoteAcknowledged: true })
  })

  it('la messagerie indisponible (409) est dite dans la fenêtre, la liste reste intacte', async () => {
    codes.listIncomingParcels.mockResolvedValue(page([item('I1')]))
    codes.getParcelParties.mockRejectedValue(Object.assign(new Error('x'), { response: { status: 409, data: { code: 'PARCEL_WITHOUT_NEED' } } }))
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getByTestId('incoming-open'))
    await settle()
    expect(screen.getByText('Messagerie indisponible')).toBeTruthy()
    expect(screen.getAllByTestId('incoming-card')).toHaveLength(1)
  })

  it('à la fermeture (Échap), le clavier revient au bouton de la carte qui l’avait ouverte', async () => {
    codes.listIncomingParcels.mockResolvedValue(page([item('I1'), item('I2')]))
    codes.getParcelParties.mockResolvedValue(RECIPIENT)
    render(wrap(createElement(IncomingParcels)))
    await settle()
    const second = screen.getAllByTestId('incoming-open')[1]
    second.focus()
    fireEvent.click(second)
    await settle()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await settle()
    expect(document.activeElement).toBe(second)
  })

  it('la fermeture de la fenêtre laisse la liste et ne relit pas la page', async () => {
    codes.listIncomingParcels.mockResolvedValue(page([item('I1')]))
    codes.getParcelParties.mockResolvedValue(RECIPIENT)
    render(wrap(createElement(IncomingParcels)))
    await settle()
    fireEvent.click(screen.getByTestId('incoming-open'))
    await settle()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(codes.listIncomingParcels).toHaveBeenCalledTimes(1)
  })
})
