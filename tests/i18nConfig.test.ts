import { describe, expect, it } from 'vitest'
import { fromAcceptLanguage, resolveLanguage, toLanguage } from '@/lib/i18n/config'
import { createTranslator, lookup, mergeBundles } from '@/lib/i18n/messages'

describe('language resolution', () => {
  it('folds regional tags into the two public languages', () => {
    expect(toLanguage('fr-CM')).toBe('fr')
    expect(toLanguage('EN_us')).toBe('en')
    expect(toLanguage('pidgin')).toBe('en')
    expect(toLanguage('de')).toBeNull()
    expect(toLanguage(undefined)).toBeNull()
  })

  it('honours Accept-Language quality weights', () => {
    expect(fromAcceptLanguage('en-US,en;q=0.9,fr;q=0.8')).toBe('en')
    expect(fromAcceptLanguage('fr;q=0.4,en;q=0.9')).toBe('en')
    expect(fromAcceptLanguage('de,es')).toBeNull()
  })

  it('cookie wins, then the browser, then French', () => {
    expect(resolveLanguage({ cookie: 'en', acceptLanguage: 'fr' })).toBe('en')
    expect(resolveLanguage({ cookie: null, acceptLanguage: 'en-GB' })).toBe('en')
    expect(resolveLanguage({ cookie: 'xx', acceptLanguage: 'de' })).toBe('fr')
    expect(resolveLanguage({})).toBe('fr')
  })
})

describe('translator', () => {
  const fr = { go: { 'a.hello': 'Bonjour {{name}}', 'a.only_fr': 'Seulement en français' }, common: { 'c.ok': 'OK' } }
  const en = { go: { 'a.hello': 'Hello {{name}}' }, common: {} }

  it('renders the reader language and falls back to French for a missing key, then to the key itself', () => {
    const missing: string[] = []
    const t = createTranslator('en', en, fr, (k) => missing.push(k))
    expect(t('a.hello', { name: 'Jo' })).toBe('Hello Jo')
    expect(t('a.only_fr')).toBe('Seulement en français')
    expect(t('c.ok')).toBe('OK')
    expect(t('nope.key')).toBe('nope.key')
    expect(missing).toEqual(['nope.key'])
  })

  it('a Core bundle refines the embedded one without dropping other keys', () => {
    const merged = mergeBundles(en, { go: { 'a.hello': 'Hi {{name}}' } })
    expect(lookup(merged, 'a.hello')).toBe('Hi {{name}}')
    expect(lookup(merged, 'go:a.hello')).toBe('Hi {{name}}')
  })
})
