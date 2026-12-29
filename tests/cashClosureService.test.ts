import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { closeMyCash, confirmRepay, debtReasonKey, getExpectedCash, isOpenDebt, listMyDebts, startRepay } from '@/services/cashClosureService'

describe('cashClosureService — caisse du livreur et dettes', () => {
  beforeEach(() => { client.get.mockReset(); client.post.mockReset() })

  it('lit ce qu’il doit remettre', async () => {
    client.get.mockResolvedValue({ data: { courierActorId: 'c', expected: 12500, currency: 'XAF', lines: 3 } })
    expect(await getExpectedCash()).toEqual({ expected: 12500, currency: 'XAF', lines: 3 })
    expect(client.get).toHaveBeenCalledWith('/api/v1/billing/cash-closures/mine/expected')
  })

  it('clôture avec un montant entier et une remarque rognée ; refuse un montant négatif sans appeler le Core', async () => {
    client.post.mockResolvedValue({ data: { id: 'k1', expected: 12500, remitted: 12000, variance: 500, currency: 'XAF', status: 'NOTED' } })
    const c = await closeMyCash(12000.4, '  ok  ')
    expect(client.post).toHaveBeenCalledWith('/api/v1/billing/cash-closures', { remittedAmount: 12000, note: 'ok' })
    expect(c).toMatchObject({ variance: 500, status: 'NOTED' })
    client.post.mockClear()
    await expect(closeMyCash(-1)).rejects.toThrow()
    await expect(closeMyCash(Number.NaN)).rejects.toThrow()
    expect(client.post).not.toHaveBeenCalled()
  })

  it('n’envoie pas de remarque vide', async () => {
    client.post.mockResolvedValue({ data: {} })
    await closeMyCash(0, '   ')
    expect(client.post).toHaveBeenCalledWith('/api/v1/billing/cash-closures', { remittedAmount: 0 })
  })

  it('liste les dettes et ne propose le remboursement que pour celles qui sont OPEN', async () => {
    client.get.mockResolvedValue({ data: [
      { id: 'a', reason: 'CASH_VARIANCE', amount: 3000, currency: 'XAF', status: 'OPEN' },
      { id: 'b', reason: 'RETURN_COST', amount: 900, status: 'PENDING' },
      { id: 'c', reason: 'CANCELLATION_FEE', amount: 100, status: 'REPAID' },
    ] })
    const debts = await listMyDebts()
    expect(debts.filter(isOpenDebt).map((d) => d.id)).toEqual(['a'])
    expect(debts[1].currency).toBe('XAF')
  })

  it('rembourse par défi puis code', async () => {
    client.post.mockResolvedValueOnce({ data: { debtId: 'a', challengeToken: 'tok', codePreview: '12' } }).mockResolvedValueOnce({ data: { id: 'a', status: 'REPAID', amount: 3000 } })
    const ch = await startRepay('a')
    expect(ch).toEqual({ debtId: 'a', challengeToken: 'tok', codePreview: '12' })
    const d = await confirmRepay('a', ch.challengeToken, '123456')
    expect(client.post).toHaveBeenLastCalledWith('/api/v1/billing/debts/a/repay', { challengeToken: 'tok', code: '123456' })
    expect(d.status).toBe('REPAID')
  })

  it('un motif inconnu d’un Core plus récent retombe sur un libellé neutre', () => {
    expect(debtReasonKey('CASH_VARIANCE')).toBe('freelancer.cashclosure.reason_CASH_VARIANCE')
    expect(debtReasonKey('SOMETHING_NEW')).toBe('freelancer.cashclosure.reason_OTHER')
  })
})
