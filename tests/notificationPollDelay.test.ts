import { describe, it, expect } from 'vitest'
import { nextPollDelay } from '@/components/notifications/NotificationBell'

describe('nextPollDelay', () => {
  it('polls every minute while the Core answers', () => expect(nextPollDelay(0)).toBe(60_000))
  it('doubles after each consecutive failure', () => {
    expect(nextPollDelay(1)).toBe(120_000)
    expect(nextPollDelay(2)).toBe(240_000)
  })
  it('never exceeds ten minutes', () => {
    expect(nextPollDelay(10)).toBe(600_000)
    expect(nextPollDelay(1000)).toBe(600_000)
  })
})
