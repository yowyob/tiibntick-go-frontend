import { beforeEach, describe, expect, it } from 'vitest'
import { setGlobalTranslator } from '@/lib/i18n/global'
import { appLocale, formatDate, formatDateTime } from '@/lib/formatDate'

const speak = (tag: string) => setGlobalTranslator(((k: string) => (k === 'format.locale' ? tag : k)) as never)

describe('formatDate — dates du Core dans la langue active', () => {
  beforeEach(() => { speak('fr-FR') })

  it('lit un instant en secondes avec décimales, jamais « Invalid Date »', () => {
    expect(formatDateTime(1798708778.915416)).not.toMatch(/Invalid/)
    expect(formatDateTime('1798708778.915416')).toBe(formatDateTime(1798708778915))
    expect(formatDate(1798708778.9)).toMatch(/\d/)
  })
  it('absent ou illisible → tiret', () => {
    expect(formatDateTime(undefined)).toBe('—')
    expect(formatDateTime(null)).toBe('—')
    expect(formatDateTime('pas une date')).toBe('—')
  })
  it('suit la langue : même instant, deux écritures', () => {
    const fr = formatDate('2026-12-31T12:00:00Z')
    speak('en-GB'); expect(appLocale()).toBe('en-GB')
    expect(formatDate('2026-12-31T12:00:00Z')).toBe('31/12/2026')
    expect(fr).toBe('31/12/2026') // fr-FR et en-GB écrivent la date numérique pareil ; la différence se voit sur les nombres
    expect((1234567).toLocaleString(appLocale())).not.toBe((1234567).toLocaleString('fr-FR'))
  })
  it('sans traducteur actif : français par défaut', () => {
    setGlobalTranslator((() => undefined) as never)
    expect(appLocale()).toBe('fr-FR')
  })
})
