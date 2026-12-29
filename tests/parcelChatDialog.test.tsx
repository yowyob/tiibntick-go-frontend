// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ParcelChatDialog } from '@/components/parcel/ParcelChatDialog'
import { ParcelChatButton } from '@/components/parcel/ParcelChatButton'
import { forgetParties } from '@/components/parcel/useParcelParties'
import { I18nProvider } from '@/context/I18nContext'
import fr from '@/locales/fr.json'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const codes = vi.hoisted(() => ({ getParcelParties: vi.fn(), sendParcelCode: vi.fn(), forwardParcelCode: vi.fn(), revealParcelCode: vi.fn() }))
const chat = vi.hoisted(() => ({ listParcelMessages: vi.fn(), postParcelMessage: vi.fn(), markParcelRead: vi.fn(), listParcelThreads: vi.fn(), openParcelStream: vi.fn() }))
vi.mock('@/services/parcelCodeService', () => codes)
vi.mock('@/services/parcelChatService', () => chat)
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me', firstName: 'Awa', lastName: 'Ndiaye' } }) }))
vi.mock('@/context/AccountContext', () => ({ useAccount: () => ({ account: { userId: 'me' } }) }))

const wrap = (el: React.ReactElement) => createElement(I18nProvider, { initialLanguage: 'fr', initialBundle: fr as any } as any, el)
const dialog = () => wrap(createElement(ParcelChatDialog, { parcelId: 'D1', open: true, onOpenChange: () => {} }))
const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }

const OWNER = { deliveryId: 'D1', needId: 'N1', status: 'IN_TRANSIT', myRoles: ['CLIENT'], others: [
  { key: 'u-c', role: 'FREELANCER', name: 'Jo Kamga' }, { key: 'u-r', role: 'RECIPIENT', name: 'Awa Dest' } ] }
const RECIPIENT = { deliveryId: 'D1', needId: 'N1', status: 'IN_TRANSIT', myRoles: ['RECIPIENT'], others: [
  { key: 'u-c', role: 'FREELANCER', name: 'Jo Kamga' }, { key: 'rp-1', role: 'RELAY', name: 'Relais Akwa' }, { key: 'u-o', role: 'CLIENT', name: 'Marc' } ] }

const msg = (id: string, kind: string, content: string, sender = 'u-c', role = 'FREELANCER') => ({
  id, announcementId: 'D1', senderId: sender, content, kind, createdAt: '2026-12-24T10:00:00Z', readAt: null,
  sender: { id: sender, firstName: 'X', lastName: 'Y', userType: role === 'FREELANCER' ? 'LIVREUR' : role },
})

beforeEach(() => {
  forgetParties()
  for (const f of [...Object.values(codes), ...Object.values(chat)]) f.mockReset()
  chat.listParcelMessages.mockResolvedValue([])
  chat.listParcelThreads.mockResolvedValue([])
  chat.markParcelRead.mockResolvedValue(0)
  chat.openParcelStream.mockReturnValue(() => {})
})
afterEach(() => { cleanup(); window.localStorage.removeItem('token') })

describe('messagerie du colis : les états', () => {
  it('squelette pendant la lecture des interlocuteurs, puis le contenu', async () => {
    let resolve!: (v: unknown) => void
    codes.getParcelParties.mockReturnValue(new Promise((r) => { resolve = r }))
    render(dialog())
    expect(screen.getAllByRole('status').some((e) => e.getAttribute('aria-busy') === 'true')).toBe(true)
    await act(async () => { resolve(OWNER) })
    await settle()
    expect(screen.getByRole('button', { name: /Jo Kamga/ })).toBeTruthy()
  })

  it('erreur avec « Réessayer » : un second essai affiche le contenu', async () => {
    codes.getParcelParties.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(OWNER)
    render(dialog())
    await settle()
    expect(screen.getByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }))
    await settle()
    expect(screen.getByRole('button', { name: /Jo Kamga/ })).toBeTruthy()
    expect(codes.getParcelParties).toHaveBeenCalledTimes(2)
  })

  it('vide : personne d’autre n’est rattaché au colis', async () => {
    codes.getParcelParties.mockResolvedValue({ ...OWNER, others: [] })
    render(dialog())
    await settle()
    expect(screen.getByText(/Personne d’autre n’est encore rattaché/)).toBeTruthy()
    expect(chat.listParcelMessages).not.toHaveBeenCalled()
  })

  it('livraison sans besoin : messagerie indisponible, sans bouton de réessai', async () => {
    codes.getParcelParties.mockRejectedValue(Object.assign(new Error('x'), { response: { status: 409, data: { code: 'PARCEL_WITHOUT_NEED' } } }))
    render(dialog())
    await settle()
    expect(screen.getByText('Messagerie indisponible')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull()
  })

  it('conversation vide puis contenu : codes en bulles masquées, trace de la plateforme, jamais de code en clair', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    chat.listParcelMessages.mockResolvedValue([
      msg('m1', 'TEXT', 'Je suis devant'),
      msg('m2', 'CODE', '[code]', 'me', 'CLIENT'),
      msg('m3', 'SYSTEM', 'Code de retrait transmis par la plateforme.', 'me', 'CLIENT'),
    ])
    const { container } = render(dialog())
    await settle()
    expect(chat.listParcelMessages).toHaveBeenCalledWith('D1', 'u-c')
    expect(screen.getByText('Je suis devant')).toBeTruthy()
    expect(screen.getByText('Code envoyé')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Afficher le code' })).toBeTruthy()
    expect(screen.getByText('Code de retrait transmis par la plateforme.')).toBeTruthy()
    expect(container.ownerDocument.body.textContent).not.toMatch(/\d{6}/)
  })

  it('lecture de la conversation en échec : message et « Réessayer »', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    chat.listParcelMessages.mockRejectedValueOnce(Object.assign(new Error('x'), { response: { status: 500 } })).mockResolvedValueOnce([msg('m1', 'TEXT', 'Salut')])
    render(dialog())
    await settle()
    expect(screen.getByTestId('chat-error')).toBeTruthy()
    fireEvent.click(within(screen.getByTestId('chat-error')).getByRole('button', { name: /Réessayer/ }))
    await settle()
    expect(screen.getByText('Salut')).toBeTruthy()
  })
})

describe('messagerie du colis : « c’est moi » = l’auteur que le Core inscrit', () => {
  const SUB = '3f2b8c1e-5a47-4d0e-9b7a-1c2d3e4f5a6b'
  const ACTOR = '99999999-aaaa-4bbb-8ccc-dddddddddddd'
  const jwt = (claims: Record<string, unknown>) => `e30.${btoa(JSON.stringify(claims)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}.sig`

  it('le claim sub du jeton prime : un message dont senderId = sub est le mien, celui de l’identifiant d’acteur ne l’est pas', async () => {
    window.localStorage.setItem('token', jwt({ sub: SUB, actor: ACTOR }))
    codes.getParcelParties.mockResolvedValue(OWNER)
    chat.listParcelMessages.mockResolvedValue([
      msg('m1', 'CODE', '[code]', SUB, 'CLIENT'),
      msg('m2', 'CODE', '[code]', ACTOR, 'FREELANCER'),
    ])
    render(dialog())
    await settle()
    expect(screen.getAllByText('Code envoyé')).toHaveLength(1)
    expect(screen.getAllByText('Code reçu')).toHaveLength(1)
  })

  it('sans jeton lisible, repli sur le userId de GET /users/me', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    chat.listParcelMessages.mockResolvedValue([msg('m1', 'CODE', '[code]', 'me', 'CLIENT')])
    render(dialog())
    await settle()
    expect(screen.getByText('Code envoyé')).toBeTruthy()
  })
})

describe('messagerie du colis : conversation ouverte d’office', () => {
  it('s’ouvre sur la conversation où l’on a écrit à la personne, pas sur la première de la liste', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    chat.listParcelThreads.mockResolvedValue([{ with: 'u-c', unread: 0 }, { with: 'u-r', unread: 2 }])
    render(dialog())
    await settle()
    expect(chat.listParcelMessages).toHaveBeenLastCalledWith('D1', 'u-r')
    expect(screen.getByRole('button', { name: /Awa Dest/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('un choix fait par la personne n’est jamais défait par l’arrivée des non-lus', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    let resolveThreads!: (v: unknown) => void
    chat.listParcelThreads.mockReturnValue(new Promise((r) => { resolveThreads = r }))
    render(dialog())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Jo Kamga/ }))
    await act(async () => { resolveThreads([{ with: 'u-r', unread: 3 }]) })
    await settle()
    expect(screen.getByRole('button', { name: /Jo Kamga/ }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('messagerie du colis : changer d’interlocuteur en cours de lecture', () => {
  it('la réponse tardive de l’ancienne conversation n’est jamais montrée dans la nouvelle', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    let resolveCourier!: (v: unknown) => void
    chat.listParcelMessages.mockImplementation((_d: string, withKey: string) =>
      withKey === 'u-c' ? new Promise((r) => { resolveCourier = r }) : Promise.resolve([msg('r1', 'TEXT', 'Message du destinataire', 'u-r', 'RECIPIENT')]))
    render(dialog())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Awa Dest/ }))
    await settle()
    expect(screen.getByText('Message du destinataire')).toBeTruthy()
    await act(async () => { resolveCourier([msg('c1', 'TEXT', 'Secret du livreur')]) })
    await settle()
    expect(screen.queryByText('Secret du livreur')).toBeNull()
    expect(screen.getByText('Message du destinataire')).toBeTruthy()
  })
})

describe('messagerie du colis : écrire et envoyer un code', () => {
  it('envoie un message à l’interlocuteur choisi', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    chat.postParcelMessage.mockResolvedValue(msg('m9', 'TEXT', 'Bonjour', 'me', 'CLIENT'))
    render(dialog())
    await settle()
    fireEvent.change(screen.getByLabelText('Votre message'), { target: { value: 'Bonjour' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    await settle()
    expect(chat.postParcelMessage).toHaveBeenCalledWith('D1', 'u-c', 'Bonjour')
  })

  it('un code à 6 chiffres masqué par le Core (warning CONTENT_MASKED) : l’auteur est prévenu d’utiliser « Envoyer le code », le message reste affiché masqué', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    chat.postParcelMessage.mockResolvedValue({ ...msg('m9', 'TEXT', '••••••', 'me', 'CLIENT'), warning: 'CONTENT_MASKED' })
    render(dialog())
    await settle()
    expect(screen.queryByTestId('content-masked-warning')).toBeNull()
    fireEvent.change(screen.getByLabelText('Votre message'), { target: { value: 'mon code est 482915' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    await settle()
    const warning = screen.getByTestId('content-masked-warning')
    expect(warning.getAttribute('role')).toBe('alert')
    expect(warning.textContent).toMatch(/Un code à 6 chiffres a été masqué/)
    expect(warning.textContent).toMatch(/Envoyer le code de retrait/)
    expect(screen.getByText('••••••')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/482915/)
    // l'avertissement se ferme, et ne revient pas sur un envoi sans masquage
    fireEvent.click(within(warning).getByRole('button'))
    expect(screen.queryByTestId('content-masked-warning')).toBeNull()
  })

  it('un message sans avertissement n’affiche rien', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    chat.postParcelMessage.mockResolvedValue(msg('m9', 'TEXT', 'Bonjour', 'me', 'CLIENT'))
    render(dialog())
    await settle()
    fireEvent.change(screen.getByLabelText('Votre message'), { target: { value: 'Bonjour' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    await settle()
    expect(screen.queryByTestId('content-masked-warning')).toBeNull()
  })

  it('code de retrait : l’avertissement d’abord, rien ne part sans la confirmation, puis l’envoi avec remoteAcknowledged', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    codes.sendParcelCode.mockResolvedValue({ messageId: 'mc', deliveryId: 'D1', with: 'u-c', kind: 'PICKUP' })
    render(dialog())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le code de retrait' }))
    expect(screen.getByText('Envoyer un code à distance l’expose : n’envoyez-le qu’à la personne attendue.')).toBeTruthy()
    const confirm = screen.getByRole('button', { name: 'Envoyer le code' }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.click(confirm)
    expect(codes.sendParcelCode).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('checkbox'))
    expect(confirm.disabled).toBe(false)
    fireEvent.click(confirm)
    await settle()
    expect(codes.sendParcelCode).toHaveBeenCalledWith('D1', { kind: 'PICKUP', toUserId: 'u-c', remoteAcknowledged: true })
    expect(screen.queryByTestId('code-action-panel')).toBeNull()
  })

  it('à l’ouverture du panneau d’envoi, le focus y arrive (le bouton qui l’a ouvert a disparu)', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    render(dialog())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le code de retrait' }))
    await settle()
    expect(document.activeElement).toBe(screen.getByTestId('code-action-panel'))
    expect(screen.getByTestId('code-action-panel').getAttribute('aria-label')).toBe('Envoyer le code de retrait')
  })

  it('code de livraison : proposé pour le destinataire (pas pour le livreur) et envoyé en DELIVERY', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    codes.sendParcelCode.mockResolvedValue({ messageId: 'mc', deliveryId: 'D1', with: 'u-r', kind: 'DELIVERY' })
    render(dialog())
    await settle()
    expect(screen.queryByRole('button', { name: 'Envoyer le code de livraison' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Awa Dest/ }))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le code de livraison' }))
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le code' }))
    await settle()
    expect(codes.sendParcelCode).toHaveBeenCalledWith('D1', { kind: 'DELIVERY', toUserId: 'u-r', remoteAcknowledged: true })
  })

  it('un refus du Core est lu dans le panneau, la confirmation reste cochée, aucun rejeu automatique', async () => {
    codes.getParcelParties.mockResolvedValue({ ...OWNER, others: [OWNER.others[1]] })
    codes.sendParcelCode.mockRejectedValue(Object.assign(new Error('x'), { response: { status: 409, data: { code: 'RECIPIENT_HAS_NO_ACCOUNT' } } }))
    render(dialog())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le code de livraison' }))
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le code' }))
    await settle()
    expect(screen.getByRole('alert').textContent).toContain('n’a pas de compte')
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
    expect(codes.sendParcelCode).toHaveBeenCalledTimes(1)
    await settle()
    expect(codes.sendParcelCode).toHaveBeenCalledTimes(1)
  })

  it('le bouton d’envoi est occupé pendant l’envoi (pas de double envoi)', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    let resolve!: (v: unknown) => void
    codes.sendParcelCode.mockReturnValue(new Promise((r) => { resolve = r }))
    render(dialog())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le code de retrait' }))
    fireEvent.click(screen.getByRole('checkbox'))
    const confirm = screen.getByRole('button', { name: 'Envoyer le code' }) as HTMLButtonElement
    fireEvent.click(confirm)
    await settle()
    expect(confirm.disabled).toBe(true)
    expect(confirm.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(confirm)
    expect(codes.sendParcelCode).toHaveBeenCalledTimes(1)
    await act(async () => { resolve({ messageId: 'mc', deliveryId: 'D1', with: 'u-c', kind: 'PICKUP' }) })
  })

  it('un destinataire ne peut pas envoyer de code de retrait ni de livraison, seulement transférer celui qu’il a reçu', async () => {
    codes.getParcelParties.mockResolvedValue(RECIPIENT)
    chat.listParcelMessages.mockResolvedValue([msg('mc', 'CODE', '[code]', 'u-o', 'CLIENT')])
    codes.revealParcelCode.mockResolvedValue({ messageId: 'mc', deliveryId: 'D1', kind: 'DELIVERY', state: 'OPEN', code: '112233' })
    codes.forwardParcelCode.mockResolvedValue({ messageId: 'mf', deliveryId: 'D1', with: 'rp-1', kind: 'DELIVERY' })
    render(dialog())
    await settle()
    expect(screen.queryByRole('button', { name: /Envoyer le code de/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Transférer' }))
    expect(screen.getByText('Envoyer un code à distance l’expose : n’envoyez-le qu’à la personne attendue.')).toBeTruthy()
    // Les destinataires possibles sont le livreur et le guichet — pas l’expéditeur.
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    fireEvent.click(screen.getByRole('radio', { name: /Relais Akwa/ }))
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le code' }))
    await settle()
    expect(codes.forwardParcelCode).toHaveBeenCalledWith('mc', { toRelayPointId: 'rp-1', remoteAcknowledged: true })
  })
})

describe('entrée « Messagerie du colis »', () => {
  const button = (id = 'D1') => wrap(createElement(ParcelChatButton, { parcelId: id }))

  it('visible quand la messagerie existe', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    render(button())
    await settle()
    expect((screen.getByTestId('parcel-chat-button') as HTMLButtonElement).disabled).toBe(false)
  })

  it('absente quand la livraison n’a pas de besoin (PARCEL_WITHOUT_NEED)', async () => {
    codes.getParcelParties.mockRejectedValue(Object.assign(new Error('x'), { response: { status: 409, data: { code: 'PARCEL_WITHOUT_NEED' } } }))
    render(button())
    await settle()
    expect(screen.queryByTestId('parcel-chat-button')).toBeNull()
  })

  it('reste visible après une simple panne : la fenêtre propose de réessayer', async () => {
    codes.getParcelParties.mockRejectedValue(new Error('Network Error'))
    render(button())
    await settle()
    expect(screen.getByTestId('parcel-chat-button')).toBeTruthy()
  })

  it('une seule lecture des interlocuteurs pour le bouton et la fenêtre ouverte juste après', async () => {
    codes.getParcelParties.mockResolvedValue(OWNER)
    render(button())
    await settle()
    fireEvent.click(screen.getByTestId('parcel-chat-button'))
    await settle()
    expect(codes.getParcelParties).toHaveBeenCalledTimes(1)
  })
})
