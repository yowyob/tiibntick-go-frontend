import { describe, expect, it } from 'vitest'
import { creationLanguage } from '@/lib/i18n/request'

const req = (cookie?: string, accept?: string) => ({
  headers: new Headers(accept ? { 'accept-language': accept } : {}),
  cookies: { get: (n: string) => (n === 'tnt_lang' && cookie ? { value: cookie } : undefined) },
})

describe('creationLanguage', () => {
  it('prefers the language the form sent explicitly', () => {
    expect(creationLanguage(req('fr', 'fr-FR'), 'en')).toBe('en')
  })
  it('falls back to the language the visitor already chose', () => {
    expect(creationLanguage(req('en', 'fr-FR'))).toBe('en')
  })
  it('then to the browser language, then to French', () => {
    expect(creationLanguage(req(undefined, 'en-GB,en;q=0.8'))).toBe('en')
    expect(creationLanguage(req())).toBe('fr')
  })
  it('ignores an unsupported explicit value', () => {
    expect(creationLanguage(req('en'), 'de')).toBe('en')
    expect(creationLanguage(req('en'), 42)).toBe('en')
  })
})
