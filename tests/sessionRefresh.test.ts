import { describe, expect, it, vi } from 'vitest'
import {
  AuthHttpError,
  isDefinitiveRejection,
  needsRefresh,
  refreshWithRetry,
  tokenExpiryMs,
  REFRESH_LEEWAY_MS,
} from '@/lib/session-refresh'

function jwt(exp?: number) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  return `${b64({ alg: 'HS256' })}.${b64(exp === undefined ? {} : { exp })}.sig`
}
const NOW = 1_800_000_000_000

describe('needsRefresh', () => {
  it('renouvelle avant l\'expiration, pas seulement après', () => {
    expect(needsRefresh(jwt(NOW / 1000 + 600), NOW)).toBe(false) // 10 min restantes
    expect(needsRefresh(jwt(NOW / 1000 + 90), NOW)).toBe(true) // 90 s < marge de 2 min
    expect(needsRefresh(jwt(NOW / 1000 - 5), NOW)).toBe(true) // déjà expiré
  })
  it('ne renouvelle pas un jeton sans exp ou illisible', () => {
    expect(needsRefresh(jwt(), NOW)).toBe(false)
    expect(needsRefresh('pas-un-jwt', NOW)).toBe(false)
    expect(needsRefresh(null, NOW)).toBe(false)
    expect(tokenExpiryMs(jwt(1000))).toBe(1_000_000)
  })
  it('marge par défaut = 2 minutes', () => expect(REFRESH_LEEWAY_MS).toBe(120_000))
})

describe('isDefinitiveRejection', () => {
  it('400/401/403 sont définitifs, réseau / 5xx / 408 / 429 sont transitoires', () => {
    for (const s of [400, 401, 403]) expect(isDefinitiveRejection(new AuthHttpError('x', s))).toBe(true)
    for (const s of [408, 429, 500, 502, 503]) expect(isDefinitiveRejection(new AuthHttpError('x', s))).toBe(false)
    expect(isDefinitiveRejection(new TypeError('Failed to fetch'))).toBe(false)
    expect(isDefinitiveRejection(new AuthHttpError('réseau'))).toBe(false)
  })
})

describe('refreshWithRetry', () => {
  const sleep = vi.fn(async (_ms: number) => {})

  it('réussit au premier essai sans attendre', async () => {
    sleep.mockClear()
    expect(await refreshWithRetry(async () => 'ok', { sleep })).toBe('ok')
    expect(sleep).not.toHaveBeenCalled()
  })

  it('réessaie les erreurs transitoires avec un backoff exponentiel puis réussit', async () => {
    sleep.mockClear()
    const attempt = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new AuthHttpError('indisponible', 503))
      .mockResolvedValue('jeton')
    expect(await refreshWithRetry(attempt, { sleep, baseDelayMs: 100 })).toBe('jeton')
    expect(attempt).toHaveBeenCalledTimes(3)
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200])
  })

  it('refus définitif : renvoie null tout de suite (la session est perdue)', async () => {
    const attempt = vi.fn().mockRejectedValue(new AuthHttpError('Session expirée', 401))
    expect(await refreshWithRetry(attempt, { sleep })).toBeNull()
    expect(attempt).toHaveBeenCalledTimes(1)
  })

  it('erreurs transitoires épuisées : relance l\'erreur au lieu de renvoyer null (pas de déconnexion)', async () => {
    const boom = new AuthHttpError('Core indisponible', 502)
    const attempt = vi.fn().mockRejectedValue(boom)
    await expect(refreshWithRetry(attempt, { sleep, retries: 2 })).rejects.toBe(boom)
    expect(attempt).toHaveBeenCalledTimes(3)
  })
})
