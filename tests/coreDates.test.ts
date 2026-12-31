import { describe, expect, it } from 'vitest'
import { normalizeCoreDates } from '@/lib/coreDates'

describe('normalizeCoreDates', () => {
  it('turns the epoch seconds of the Core (with decimals) into ISO text, in lists and nested objects', () => {
    const data = [{ createdAt: 1798708778.915416, myResponse: { respondedAt: 1798708780.307118, proposedPrice: 2500 } }]
    normalizeCoreDates(data)
    expect(data[0].createdAt).toBe('2026-12-31T09:19:38.915Z')
    expect((data[0].myResponse as unknown as { respondedAt: string }).respondedAt).toBe('2026-12-31T09:19:40.307Z')
  })
  it('keeps text dates, amounts, counters and null as they are', () => {
    const data = { createdAt: '2026-12-31T08:00:00Z', updatedAt: null, amount: 1798708778, count: 5, expiresAt: 12 }
    normalizeCoreDates(data)
    expect(data).toEqual({ createdAt: '2026-12-31T08:00:00Z', updatedAt: null, amount: 1798708778, count: 5, expiresAt: 12 })
  })
  it('reads milliseconds too, and survives non-objects', () => {
    const data = { issuedAt: 1798708778000 }
    normalizeCoreDates(data)
    expect(data.issuedAt).toBe('2026-12-31T09:19:38.000Z')
    expect(normalizeCoreDates('x')).toBe('x')
    expect(normalizeCoreDates(null)).toBeNull()
  })
})

import { coreInstantToIso } from '@/lib/coreDates'

describe('coreInstantToIso', () => {
  it('reads the seconds the profile route hands over as text', () => {
    expect(coreInstantToIso('1798710625.47003')).toBe('2026-12-31T09:50:25.470Z')
    expect(coreInstantToIso(1798710625)).toBe('2026-12-31T09:50:25.000Z')
  })
  it('keeps an ISO text and drops an empty value', () => {
    expect(coreInstantToIso('2026-12-31T08:00:00Z')).toBe('2026-12-31T08:00:00Z')
    expect(coreInstantToIso(null)).toBeUndefined()
    expect(coreInstantToIso('')).toBeUndefined()
  })
})

describe('dates en tableau (litiges)', () => {
  it('lit [année, mois, jour, h, min, s, ns] comme un instant UTC', () => {
    expect(coreInstantToIso([2026, 12, 31, 12, 33, 3, 854213000])).toBe('2026-12-31T12:33:03.854Z')
    expect(coreInstantToIso([2027, 1, 10])).toBe('2027-01-10T00:00:00.000Z')
  })
  it('normalise filedAt et deadline d\'un litige, sans toucher un autre tableau', () => {
    const d = normalizeCoreDates({ filedAt: [2026, 12, 31, 12, 33, 3, 0], deadline: [2027, 1, 10, 12, 0, 0, 0], tags: [1, 2, 3] })
    expect(d.filedAt).toBe('2026-12-31T12:33:03.000Z')
    expect(d.deadline).toBe('2027-01-10T12:00:00.000Z')
    expect(d.tags).toEqual([1, 2, 3])
  })
})
