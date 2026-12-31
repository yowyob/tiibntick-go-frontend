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
