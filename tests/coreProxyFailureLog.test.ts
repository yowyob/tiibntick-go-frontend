import { describe, expect, it } from 'vitest'
import { summarizeUpstreamError } from '@/lib/server/upstreamDiagnostics'

describe('summarizeUpstreamError', () => {
  it('met le statut et la raison du Core sur une ligne', () => {
    expect(summarizeUpstreamError(502, '{"detail":"The Kernel answered HTTP 403:\n  access denied"}'))
      .toBe('HTTP 502: {"detail":"The Kernel answered HTTP 403: access denied"}')
  })
  it('coupe les longs corps et accepte un corps vide', () => {
    const long = summarizeUpstreamError(500, 'x'.repeat(1000))
    expect(long.length).toBeLessThan(330)
    expect(long.endsWith('…')).toBe(true)
    expect(summarizeUpstreamError(503, '')).toBe('HTTP 503')
  })
})

import { describeToken, tokenMayBeAtFault } from '@/lib/server/upstreamDiagnostics'

const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`

describe('describeToken', () => {
  it('résume l\'émetteur, l\'audience, l\'espace et la validité, sans identité', () => {
    const now = 1_000_000_000_000
    const d = describeToken(`Bearer ${jwt({ iss: 'https://kernel', aud: ['a', 'b'], azp: 'go', tid: 'T1', sub: 'SECRET', email: 'x@y.z', exp: now / 1000 + 120 })}`, now)
    expect(d).toContain('iss=https://kernel')
    expect(d).toContain('aud=a,b')
    expect(d).toContain('tid=T1')
    expect(d).toContain('expiresIn=120s')
    expect(d).not.toContain('SECRET')
    expect(d).not.toContain('x@y.z')
  })
  it('donne la taille du jeton et ses deux plus gros blocs, jamais leur contenu', () => {
    const t = jwt({ sub: 'S', permissions: Array.from({ length: 300 }, (_, i) => `perm:${i}`), roles: ['A'], exp: 10 })
    const d = describeToken(t, 100_000)!
    expect(d).toContain(`len=${t.length}`)
    expect(d).toMatch(/biggest=permissions:\d+,/)
    expect(d).not.toContain('perm:1')
  })
  it('un jeton expiré se voit au signe négatif ; une chaîne qui n\'est pas un JWT donne null', () => {
    expect(describeToken(jwt({ exp: 10 }), 100_000)).toContain('expiresIn=-90s')
    expect(describeToken('pas-un-jwt')).toBeNull()
    expect(describeToken(undefined)).toBeNull()
  })
  it('le jeton n\'est suspecté que pour 401/403 ou un 502 « Kernel HTTP 401/403 »', () => {
    expect(tokenMayBeAtFault(403, '')).toBe(true)
    expect(tokenMayBeAtFault(502, '{"detail":"The Kernel answered HTTP 401"}')).toBe(true)
    expect(tokenMayBeAtFault(502, '{"detail":"The Kernel answered HTTP 500"}')).toBe(false)
    expect(tokenMayBeAtFault(500, '')).toBe(false)
  })
})
