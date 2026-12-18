import { describe, expect, it } from 'vitest'
import { formatMessage } from '@/lib/i18n/format'

const plain = (s: string) => s.replace(/[  ]/g, ' ')

describe('formatMessage', () => {
  it('replaces parameters and leaves a missing one visible', () => {
    expect(formatMessage('Colis {{id}} livré par {{driver}}', 'fr', { id: 'PKG-1', driver: 'Jo' })).toBe('Colis PKG-1 livré par Jo')
    expect(formatMessage('Colis {{id}} / {{other}}', 'fr', { id: '1' })).toBe('Colis 1 / {{other}}')
    expect(formatMessage('[{{id}}]', 'fr', { id: null })).toBe('[]')
  })

  it('plural follows the language (French: 0 and 1 are singular)', () => {
    const fr = '{{n:plural|one=# colis|other=# colis}}'
    expect(formatMessage('{{n:plural|one=# parcel|other=# parcels}}', 'en', { n: 1 })).toBe('1 parcel')
    expect(formatMessage('{{n:plural|zero=no parcel|one=# parcel|other=# parcels}}', 'en', { n: 0 })).toBe('no parcel')
    expect(plain(formatMessage('{{n:plural|one=# parcel|other=# parcels}}', 'en', { n: 1500 }))).toBe('1,500 parcels')
    expect(formatMessage(fr, 'fr', { n: 0 })).toBe('0 colis')
  })

  it('puts the currency on the right side of the number for each language', () => {
    expect(plain(formatMessage('{{a:money}}', 'fr', { a: 1500 }))).toBe('1 500 XAF')
    expect(plain(formatMessage('{{a:money}}', 'en', { a: 1500 }))).toBe('XAF 1,500')
    expect(plain(formatMessage('{{a:money|NGN}}', 'en', { a: 12.5 }))).toBe('NGN 12.50')
  })

  it('formats distance, dates and times in the reader language and the Douala zone', () => {
    expect(plain(formatMessage('{{d:distance}}', 'fr', { d: 0.85 }))).toBe('850 m')
    expect(plain(formatMessage('{{d:distance}}', 'en', { d: 4.25 }))).toBe('4.3 km')
    expect(plain(formatMessage('{{t:time}}', 'fr', { t: '2030-03-05T12:00:00Z' }))).toMatch(/13[:h]00/)
    expect(formatMessage('{{t:date}}', 'en', { t: '2030-03-05T12:00:00Z' })).toContain('Mar')
  })

  it('never throws on bad input', () => {
    expect(formatMessage('{{n:number}}', 'fr', { n: 'abc' })).toBe('{{n:number}}')
    expect(formatMessage('unterminated {{x', 'fr', { x: 1 })).toBe('unterminated {{x')
    expect(formatMessage('{{t:datetime}}', 'fr', { t: 'not a date' })).toBe('{{t:datetime}}')
  })
})
