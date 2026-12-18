import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

const seen: Array<{ method: string; url: string; body: any }> = []
let server: http.Server
let withdrawalsOpen = true

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      seen.push({ method: req.method!, url: req.url!, body: raw ? JSON.parse(raw) : undefined })
      const json = (code: number, body?: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)) }
      const u = req.url!
      if (u === '/billing/kernel-wallet/me/receive-codes') return json(200, { code: 'AB12CD', expiresAt: '2026-01-01T10:00:00Z' })
      if (u === '/billing/kernel-wallet/me/transfers/challenge') return json(200, { challengeToken: 'CT-1', expiresInSeconds: 300, codePreview: 'SMS ****12' })
      if (u === '/billing/kernel-wallet/me/transfers') return json(200, { status: 'COMPLETED' })
      if (u === '/billing/kernel-wallet/withdrawals/availability') return json(200, { available: withdrawalsOpen })
      if (u === '/billing/kernel-wallet/me/withdrawals/challenge') return json(200, { challengeToken: 'CT-2', expiresInSeconds: 120 })
      if (u === '/billing/kernel-wallet/me/withdrawals') return json(200, { status: 'PENDING' })
      json(500)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('walletService — validation', () => {
  it('normalise les numéros Mobile Money camerounais', async () => {
    const { normalizeCmPhone } = await import('@/services/walletService')
    for (const ok of ['670000000', '6 70 00 00 00', '+237 670000000', '237670000000', '00237670000000', '(6)70-00-00-00']) {
      expect(normalizeCmPhone(ok)).toBe('670000000')
    }
    for (const bad of ['', '12345', '570000000', '67000000', '6700000000', 'abc']) expect(normalizeCmPhone(bad)).toBeNull()
  })

  it('valide le montant : entier FCFA > 0, plafonné au solde', async () => {
    const { validateAmount } = await import('@/services/walletService')
    expect(validateAmount('')).toMatch(/montant/i)
    expect(validateAmount('0')).toBeDefined()
    expect(validateAmount('10.5')).toMatch(/entier/)
    expect(validateAmount('-5')).toBeDefined()
    expect(validateAmount('1500')).toBeUndefined()
    expect(validateAmount('1500', 1000)).toMatch(/insuffisant/i)
  })

  it('une recharge Mobile Money exige un numéro valide ; la carte non', async () => {
    const { validateRecharge, PAYMENT_OPTIONS } = await import('@/services/walletService')
    const momo = PAYMENT_OPTIONS.find((o) => o.id === 'MOBILE_MONEY')!
    const card = PAYMENT_OPTIONS.find((o) => o.id === 'CARD')!
    expect(validateRecharge({ amount: '1000', option: momo, phone: '' })).toMatchObject({ ok: false, errors: { phone: expect.any(String) } })
    expect(validateRecharge({ amount: '1000', option: momo, phone: '+237 6 70 00 00 00' })).toMatchObject({ ok: true, payerReference: '670000000' })
    expect(validateRecharge({ amount: '1000', option: card, phone: '' })).toMatchObject({ ok: true, payerReference: undefined })
    expect(validateRecharge({ amount: '', option: card, phone: '' }).ok).toBe(false)
  })

  it('n\'expose que les couples opérateur/méthode connus du Kernel', async () => {
    const { PAYMENT_OPTIONS } = await import('@/services/walletService')
    expect(PAYMENT_OPTIONS.map((o) => [o.provider, o.method])).toEqual([['MYCOOLPAY', 'MOBILE_MONEY'], ['STRIPE', 'CARD']])
  })
})

describe('walletService — opérations confirmées par code', () => {
  it('génère un code de réception', async () => {
    vi.resetModules()
    const s = await import('@/services/walletService')
    expect(await s.generateReceiveCode()).toEqual({ code: 'AB12CD', expiresAt: '2026-01-01T10:00:00Z' })
  })

  it('transfert : défi puis confirmation avec le jeton et le code, code destinataire normalisé', async () => {
    vi.resetModules()
    seen.length = 0
    const s = await import('@/services/walletService')
    const ch = await s.transferChallenge({ recipientCode: ' ab12cd ', amount: 4750, reference: ' loyer ' })
    expect(ch).toEqual({ challengeToken: 'CT-1', expiresInSeconds: 300, codePreview: 'SMS ****12' })
    await s.confirmTransfer({ recipientCode: 'ab12cd', amount: 4750, reference: '', challengeToken: ch.challengeToken, code: ' 123456 ' })
    expect(seen[0].body).toEqual({ recipientCode: 'AB12CD', amount: 4750, reference: 'loyer' })
    expect(seen[1].body).toEqual({ recipientCode: 'AB12CD', amount: 4750, challengeToken: 'CT-1', code: '123456' })
  })

  it('retrait : disponibilité, défi, confirmation en Mobile Money / XAF', async () => {
    vi.resetModules()
    seen.length = 0
    const s = await import('@/services/walletService')
    expect(await s.withdrawalsAvailable()).toBe(true)
    withdrawalsOpen = false
    expect(await s.withdrawalsAvailable()).toBe(false)
    withdrawalsOpen = true
    const ch = await s.withdrawalChallenge({ amount: 2000, phoneNumber: '670000000' })
    await s.confirmWithdrawal({ amount: 2000, phoneNumber: '670000000', recipientName: ' Jo ', challengeToken: ch.challengeToken, code: '654321' })
    const withdraw = seen.find((r) => r.url === '/billing/kernel-wallet/me/withdrawals')!
    expect(withdraw.body).toEqual({ amount: 2000, currency: 'XAF', phoneNumber: '670000000', method: 'MOBILE_MONEY', recipientName: 'Jo', challengeToken: 'CT-2', code: '654321' })
  })

  it('retrait : une indisponibilité du Kernel est traitée comme « indisponible », sans exception', async () => {
    vi.resetModules()
    const original = process.env.TNT_CORE_URL
    process.env.TNT_CORE_URL = 'http://127.0.0.1:1'
    const s = await import('@/services/walletService')
    expect(await s.withdrawalsAvailable()).toBe(false)
    process.env.TNT_CORE_URL = original
  })
})
