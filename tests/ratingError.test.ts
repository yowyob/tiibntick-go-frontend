import { describe, expect, it } from 'vitest'
import { ratingErrorMessage } from '@/services/deliveryService'

describe('ratingErrorMessage', () => {
  it('traduit les refus du Core en messages lisibles', () => {
    const a = ratingErrorMessage({ response: { status: 409 } })
    const b = ratingErrorMessage({ response: { status: 403 } })
    const c = ratingErrorMessage({ response: { status: 400 } })
    expect(new Set([a, b, c]).size).toBe(3)
    expect([a, b, c].every((m) => !!m)).toBe(true)
  })
  it('laisse les autres erreurs à l\'appelant', () => {
    expect(ratingErrorMessage({ response: { status: 500 } })).toBeNull()
    expect(ratingErrorMessage(new Error('réseau'))).toBeNull()
    expect(ratingErrorMessage(null)).toBeNull()
  })
})
