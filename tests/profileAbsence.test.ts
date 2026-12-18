import { describe, it, expect } from 'vitest'
import { isNoProfile } from '@/lib/server/profile'

const res = (status: number, data?: unknown, ok = status >= 200 && status < 300) => ({ ok, status, success: ok, data, raw: null }) as any

describe('isNoProfile', () => {
  it('404 = pas de profil', () => expect(isNoProfile(res(404, undefined, false))).toBe(true))
  it('200 sans données (freelancers/me d\'un compte sans profil livreur) = pas de profil', () => {
    expect(isNoProfile(res(200, null))).toBe(true)
    expect(isNoProfile(res(200, ''))).toBe(true)
  })
  it('200 avec un profil, 5xx et 403 ne sont pas une absence', () => {
    expect(isNoProfile(res(200, { id: 'x' }))).toBe(false)
    expect(isNoProfile(res(502, undefined, false))).toBe(false)
    expect(isNoProfile(res(403, undefined, false))).toBe(false)
  })
})
