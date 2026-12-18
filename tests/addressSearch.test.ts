import { describe, it, expect } from 'vitest'
import { normalizeAddressSearch, extractList } from '@/lib/addressSearch'

const nested = {
  id: 'a1',
  address: { street: 'Rue Joss', quarter: 'Bonanjo', city: 'Douala', country: 'Cameroun', coordinates: { latitude: 4.05, longitude: 9.7 } },
  type: 'HOME',
}

describe('normalizeAddressSearch', () => {
  it('flattens the Core AddressDTO[]', () => {
    expect(normalizeAddressSearch([nested])).toEqual([
      { id: 'a1', street: 'Rue Joss', city: 'Douala', district: 'Bonanjo', country: 'Cameroun', latitude: 4.05, longitude: 9.7 },
    ])
  })

  it('keeps already flat suggestions', () => {
    const [s] = normalizeAddressSearch([{ id: 'x', street: 'S', city: 'C', district: 'D', country: 'K', latitude: 1, longitude: 2 }])
    expect(s).toMatchObject({ id: 'x', street: 'S', district: 'D', latitude: 1, longitude: 2 })
  })

  it.each([
    ['an envelope', { data: [nested] }],
    ['a page', { content: [nested] }],
    ['a nested page', { data: { content: [nested] } }],
    ['a JSON string', JSON.stringify([nested])],
    ['NDJSON text', JSON.stringify(nested) + '\n' + JSON.stringify({ ...nested, id: 'a2' })],
    ['a single object', nested],
  ])('never throws on %s and yields a real array', (_n, body) => {
    const out = normalizeAddressSearch(body)
    expect(Array.isArray(out)).toBe(true)
    expect(out.length).toBeGreaterThan(0)
    expect(() => out.map((x) => x.id)).not.toThrow()
  })

  it.each([[null], [undefined], [''], ['<html>502</html>'], [{ message: 'nope' }], [42]])('returns [] for %p', (body) => {
    expect(normalizeAddressSearch(body)).toEqual([])
  })

  it('drops rows with neither street nor city and de-duplicates by id', () => {
    expect(normalizeAddressSearch([{ id: 'z' }, nested, nested])).toHaveLength(1)
  })

  it('extractList is total', () => {
    expect(extractList({ results: [1, 2] })).toEqual([1, 2])
  })
})
