import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { codesRequired, confirmSelection, selectionErrorCode, startSelection, toChallenge } from '@/services/selectionPaymentService'

const ESCROW = {
  intentId: 'I1', deliveryId: 'D1', paymentMode: 'ESCROW', amount: 2500, currency: 'XAF',
  platformShare: 125, courierShare: 2375, challengeToken: 'T1', expiresInSeconds: 300, codePreview: '12••••',
}

describe('selectionPaymentService (choix payé du livreur)', () => {
  beforeEach(() => { client.get.mockReset(); client.post.mockReset() })

  it('demande le défi sur la réponse choisie, sans imposer de mode', async () => {
    client.post.mockResolvedValue({ data: ESCROW })
    const c = await startSelection('A1', 'R1')
    expect(client.post).toHaveBeenCalledWith('/api/announcements/A1/responses/R1/selection/challenge', {})
    expect(c).toMatchObject({ intentId: 'I1', deliveryId: 'D1', mode: 'ESCROW', amount: 2500, platformShare: 125, courierShare: 2375, challengeToken: 'T1' })
    expect(c.guarantee).toBeUndefined()
  })

  it('un séquestre demande un code ; les espèces et le fonds, aucun', () => {
    expect(codesRequired(toChallenge(ESCROW))).toEqual({ price: true, guarantee: false })
    expect(codesRequired(toChallenge({ ...ESCROW, paymentMode: 'CASH', challengeToken: undefined }))).toEqual({ price: false, guarantee: false })
    expect(codesRequired(toChallenge({ ...ESCROW, paymentMode: 'FUND' }))).toEqual({ price: false, guarantee: false })
  })

  it('un envoi vers un relais demande un second code pour la garantie de retour', () => {
    const c = toChallenge({ ...ESCROW, guaranteeAmount: 2500, guaranteeChallengeToken: 'G1', guaranteeCodePreview: '98••••' })
    expect(c.guarantee).toMatchObject({ amount: 2500, challengeToken: 'G1', codePreview: '98••••' })
    expect(codesRequired(c)).toEqual({ price: true, guarantee: true })
  })

  it('confirme avec les deux jetons et codes et relit l\'annonce élue', async () => {
    client.post.mockResolvedValue({ data: { deliveryId: 'D1', paymentMode: 'ESCROW', paymentStatus: 'HELD', guaranteeStatus: 'HELD', announcement: { id: 'A1', clientId: 'C1', status: 'ASSIGNED', pricingMode: 'FIXED_PRICE', trackingCode: 'TNT-1' } } })
    const r = await confirmSelection('A1', 'R1', { intentId: 'I1', challengeToken: 'T1', code: '123456', guaranteeChallengeToken: 'G1', guaranteeCode: '654321' })
    expect(client.post).toHaveBeenCalledWith('/api/announcements/A1/responses/R1/selection/confirm', {
      intentId: 'I1', challengeToken: 'T1', code: '123456', guaranteeChallengeToken: 'G1', guaranteeCode: '654321',
    })
    expect(r).toMatchObject({ deliveryId: 'D1', mode: 'ESCROW', paymentStatus: 'HELD', guaranteeStatus: 'HELD' })
    expect(r.announcement).toMatchObject({ id: 'A1', status: 'ASSIGNED', trackingCode: 'TNT-1' })
  })

  it('pour des espèces, la confirmation ne porte ni jeton ni code', async () => {
    client.post.mockResolvedValue({ data: { deliveryId: 'D1', paymentMode: 'CASH', paymentStatus: 'OPEN', announcement: { id: 'A1' } } })
    await confirmSelection('A1', 'R1', { intentId: 'I1' })
    expect(client.post.mock.calls[0][1]).toEqual({ intentId: 'I1' })
  })

  it('remonte le refus du Core tel quel (code faux, solde, intention expirée)', async () => {
    client.post.mockRejectedValue({ response: { status: 409, data: { code: 'PAYMENT_INTENT_INVALID', detail: 'expired' } } })
    await expect(confirmSelection('A1', 'R1', { intentId: 'I1', challengeToken: 'T', code: '1' })).rejects.toMatchObject({ response: { status: 409 } })
    expect(selectionErrorCode({ response: { data: { code: 'PAYMENT_INTENT_INVALID' } } })).toBe('PAYMENT_INTENT_INVALID')
  })
})
