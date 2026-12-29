// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DriverDeliveries } from '@/components/freelancer/DriverDeliveries'
import { I18nProvider } from '@/context/I18nContext'
import { blockKey, forgetBlock } from '@/lib/parcelCodes'
import fr from '@/locales/fr.json'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const submit = vi.hoisted(() => vi.fn())
const loaded = vi.hoisted(() => ({ items: [] as any[] }))
vi.mock('@/lib/offlineRuntime', () => ({ offlineFor: () => ({ submit }) }))
vi.mock('@/lib/offlineSnapshots', () => ({ readThrough: async (_u: unknown, _k: string, fn: () => Promise<unknown>) => ({ data: await fn(), savedAt: null }) }))
vi.mock('@/components/freelancer/useOfflineQueue', () => ({ useOfflineQueue: () => ({ online: true, pending: 0, stuck: 0, flushing: false, locked: false, expiring: null, unlock: async () => {}, flushNow: async () => undefined, discardStuck: async () => {} }) }))
vi.mock('@/components/freelancer/OfflineBanner', () => ({ OfflineBanner: () => null }))
vi.mock('@/components/freelancer/InvitationsPanel', () => ({ InvitationsPanel: () => null }))
vi.mock('@/components/freelancer/CashRemitPanel', () => ({ CashRemitPanel: () => null }))
vi.mock('@/components/freelancer/DeliveryProofsGallery', () => ({ DeliveryProofsGallery: () => null }))
vi.mock('@/components/freelancer/ProofCapture', () => ({ ProofCapture: () => null }))
vi.mock('@/components/payment/DriverPaymentAction', () => ({ DriverPaymentAction: () => null }))
vi.mock('@/components/ui/pooling-link', () => ({ PoolingLink: () => null }))
vi.mock('@/components/ui/track-link', () => ({ TrackLink: () => null }))
vi.mock('@/components/parcel/ParcelChatButton', () => ({ ParcelChatButton: ({ parcelId }: { parcelId: string }) => createElement('button', { 'data-testid': 'parcel-chat', 'data-parcel': parcelId }, 'Messagerie du colis') }))
vi.mock('@/services/deliveryLifecycle', async (orig) => ({ ...(await orig<typeof import('@/services/deliveryLifecycle')>()), loadDriverDeliveries: async () => loaded.items }))

const item = (status: string, extra: Record<string, unknown> = {}) => ({
  delivery: { id: 'D1', status, tarif: 1500, title: 'Colis test' },
  announcement: { title: 'Colis test', pickupAddress: { city: 'Douala' }, deliveryAddress: { city: 'Yaoundé' }, ...extra },
})

const view = () => render(createElement(I18nProvider, { initialLanguage: 'fr', initialBundle: fr as any } as any,
  createElement(DriverDeliveries, { freelancerId: 'F1', userId: 'u1', onGoToAnnouncements: () => {}, onSupport: () => {} })))

const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
const refusal = (status: number, data?: unknown) => Object.assign(new Error('x'), { response: { status, data } })
const code = () => document.getElementById('confirm-code') as HTMLInputElement
const validate = () => screen.getByRole('button', { name: 'Valider' }) as HTMLButtonElement

beforeEach(() => { submit.mockReset(); forgetBlock(blockKey('D1', 'DEPOSIT')); forgetBlock(blockKey('D1', 'PICKUP')) })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('saisie du code dans le flux du livreur : le bon libellé selon l’étape', () => {
  it.each([
    ['ASSIGNED', {}, /J.ai récupéré le colis/, 'Code de retrait', /L’expéditeur vous donne le code de retrait/],
    ['IN_TRANSIT', { destinationRelayPointId: 'R1' }, /Déposer au point relais/, 'Code de dépôt', /guichet du point relais vous dicte le code de dépôt/],
    ['AT_RELAY_HUB', {}, /Reprendre la route/, 'Code de sortie', /guichet du point relais vous dicte le code de sortie/],
    ['OUT_FOR_DELIVERY', {}, /Colis remis/, 'Code de livraison', /destinataire vous donne le code de livraison/],
  ])('%s → %s', async (status, ann, button, title, hint) => {
    loaded.items = [item(status, ann)]
    view()
    await settle()
    fireEvent.click(screen.getByRole('button', { name: button }))
    expect(screen.getByRole('heading', { name: title })).toBeTruthy()
    expect(screen.getByText(hint)).toBeTruthy()
    expect(code().getAttribute('inputmode')).toBe('numeric')
    expect(validate().disabled).toBe(true) // 6 chiffres attendus
  })

  it('envoie le code de dépôt avec le statut AT_RELAY_HUB et le point relais, puis ferme', async () => {
    loaded.items = [item('IN_TRANSIT', { destinationRelayPointId: 'R1' })]
    submit.mockResolvedValue({ queued: false, delivery: {}, proofsPending: 0 })
    view()
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Déposer au point relais/ }))
    fireEvent.change(code(), { target: { value: '12a34b56' } }) // les lettres sont écartées
    expect(code().value).toBe('123456')
    fireEvent.click(validate())
    await settle()
    expect(submit).toHaveBeenCalledWith('D1', 'AT_RELAY_HUB', { confirmationCode: '123456', relayPointId: 'R1', reason: undefined }, [])
    expect(document.getElementById('confirm-code')).toBeNull()
  })

  it('chaque livraison porte l’entrée vers la messagerie du colis (id de la livraison)', async () => {
    loaded.items = [item('ASSIGNED')]
    view()
    await settle()
    expect(screen.getByTestId('parcel-chat').getAttribute('data-parcel')).toBe('D1')
  })
})

describe('étape rangée hors ligne', () => {
  it('le badge dit « En attente » (texte traduit, pas du français en dur)', async () => {
    loaded.items = [item('ASSIGNED')]
    submit.mockResolvedValue({ queued: true })
    view()
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /J.ai récupéré le colis/ }))
    fireEvent.change(code(), { target: { value: '123456' } })
    fireEvent.click(validate())
    await settle()
    expect(document.body.textContent).toContain('· En attente')
  })
})

describe('refus du Core à la saisie : lisible, saisie conservée, jamais rejoué', () => {
  const open = async (status = 'IN_TRANSIT') => {
    loaded.items = [item(status, { destinationRelayPointId: 'R1' })]
    view()
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Déposer au point relais/ }))
    fireEvent.change(code(), { target: { value: '111111' } })
  }

  it('400 INVALID_HANDOVER_CODE : « Ce code n’est pas le bon », fenêtre ouverte, code conservé, un seul appel', async () => {
    submit.mockRejectedValue(refusal(400, { code: 'INVALID_HANDOVER_CODE' }))
    await open()
    fireEvent.click(validate())
    await settle()
    expect(screen.getByRole('alert').textContent).toContain('Ce code n’est pas le bon')
    expect(code().value).toBe('111111')
    expect(code().getAttribute('aria-invalid')).toBe('true')
    await settle()
    expect(submit).toHaveBeenCalledTimes(1)
    // Corriger le code efface le message et permet un nouvel essai volontaire.
    fireEvent.change(code(), { target: { value: '222222' } })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('409 NOT_DESTINATION_RELAY', async () => {
    submit.mockRejectedValue(refusal(409, { code: 'NOT_DESTINATION_RELAY' }))
    await open()
    fireEvent.click(validate())
    await settle()
    expect(screen.getByRole('alert').textContent).toContain('n’est pas celui de destination')
  })

  it('403 IDENTITY_REQUIRED : renvoie vers la vérification d’identité', async () => {
    submit.mockRejectedValue(refusal(403, { code: 'IDENTITY_REQUIRED', scope: 'DELIVERY' }))
    await open()
    fireEvent.click(validate())
    await settle()
    expect(screen.getByRole('alert').textContent).toContain('identité doit être vérifiée')
    expect(code().value).toBe('111111')
  })

  it('429 HANDOVER_CODE_BLOCKED : compte à rebours, champ et bouton bloqués, déblocage à la fin', async () => {
    submit.mockRejectedValue(refusal(429, { code: 'HANDOVER_CODE_BLOCKED', message: 'réessayez dans 2 minute(s).' }))
    await open()
    vi.useFakeTimers()
    fireEvent.click(validate())
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    expect(screen.getByRole('alert').textContent).toContain('bloquée')
    expect(screen.getByTestId('block-countdown').textContent).toContain('2:00')
    expect(code().disabled).toBe(true)
    expect(validate().disabled).toBe(true)

    await act(async () => { vi.advanceTimersByTime(30_000) })
    expect(screen.getByTestId('block-countdown').textContent).toContain('1:30')
    await act(async () => { vi.advanceTimersByTime(90_500) })
    expect(screen.queryByTestId('block-countdown')).toBeNull()
    expect(code().disabled).toBe(false)
    expect(code().value).toBe('111111') // saisie conservée
    expect(validate().disabled).toBe(false)
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('429 avec retryAfterSeconds dans le corps : le décompte part de cette valeur, pas de la phrase', async () => {
    submit.mockRejectedValue(refusal(429, { code: 'HANDOVER_CODE_BLOCKED', message: 'réessayez dans 12 minute(s).', retryAfterSeconds: 754 }))
    await open()
    fireEvent.click(validate())
    await settle()
    expect(screen.getByTestId('block-countdown').textContent).toContain('12:34')
  })

  it('429 avec seulement l’en-tête Retry-After : le décompte le suit', async () => {
    submit.mockRejectedValue(Object.assign(new Error('x'), { response: { status: 429, data: { code: 'HANDOVER_CODE_BLOCKED' }, headers: { 'retry-after': '95' } } }))
    await open()
    fireEvent.click(validate())
    await settle()
    expect(screen.getByTestId('block-countdown').textContent).toContain('1:35')
  })

  it('le décompte n’est pas une alerte : seul le refus est annoncé, pas chaque seconde', async () => {
    submit.mockRejectedValue(refusal(429, { code: 'HANDOVER_CODE_BLOCKED', retryAfterSeconds: 120 }))
    await open()
    fireEvent.click(validate())
    await settle()
    const countdown = screen.getByTestId('block-countdown')
    expect(countdown.closest('[role="alert"]')).toBeNull()
    expect(countdown.getAttribute('role')).toBe('timer')
    expect(screen.getByRole('alert').textContent).not.toMatch(/\d:\d\d/)
  })

  it('un blocage encore actif est retrouvé en rouvrant la fenêtre', async () => {
    submit.mockRejectedValue(refusal(429, { code: 'HANDOVER_CODE_BLOCKED', message: 'réessayez dans 10 minute(s).' }))
    await open()
    fireEvent.click(validate())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    fireEvent.click(screen.getByRole('button', { name: /Déposer au point relais/ }))
    expect(screen.getByTestId('block-countdown')).toBeTruthy()
    expect(validate().disabled).toBe(true)
  })

  it('une panne (500) reste un toast générique : la fenêtre reste ouverte, sans message de code', async () => {
    submit.mockRejectedValue(refusal(500, { message: 'boom' }))
    await open()
    fireEvent.click(validate())
    await settle()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(code().value).toBe('111111')
  })
})
