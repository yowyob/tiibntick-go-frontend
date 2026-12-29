import { describe, expect, it, vi } from 'vitest'

import { followWindows, hasMore, MAX_FOLLOWED_PAGES, nextOffset } from '@/lib/client/pagination'

describe('lib/client/pagination — listes fenêtrées du Core', () => {
  it('lit X-Has-More et X-Page-Offset, en objet comme en Headers', () => {
    expect(hasMore({ 'x-has-more': 'true' })).toBe(true)
    expect(hasMore({ 'x-has-more': 'false' })).toBe(false)
    expect(hasMore({})).toBe(false)
    expect(hasMore(undefined)).toBe(false)
    expect(hasMore(new Map([['x-has-more', 'TRUE']]) as unknown as Record<string, unknown>)).toBe(true)
    expect(nextOffset({ 'x-page-offset': '100' }, 100)).toBe(200)
    expect(nextOffset({}, 100)).toBe(100)
    expect(nextOffset({ 'x-page-offset': 'abc' }, 5)).toBe(5)
  })

  it('enchaîne les fenêtres tant qu’il en reste, et rend la liste entière', async () => {
    const read = vi.fn()
      .mockResolvedValueOnce({ rows: [3, 4], headers: { 'x-has-more': 'true', 'x-page-offset': '2' } })
      .mockResolvedValueOnce({ rows: [5], headers: { 'x-has-more': 'false', 'x-page-offset': '4' } })
    const all = await followWindows({ rows: [1, 2], headers: { 'x-has-more': 'true', 'x-page-offset': '0' } }, read)
    expect(all).toEqual([1, 2, 3, 4, 5])
    expect(read.mock.calls.map((c) => c[0])).toEqual([2, 4])
  })

  it('ne lit rien de plus quand la première fenêtre est la dernière', async () => {
    const read = vi.fn()
    expect(await followWindows({ rows: [1], headers: { 'x-has-more': 'false' } }, read)).toEqual([1])
    expect(read).not.toHaveBeenCalled()
  })

  it('s’arrête sur une fenêtre vide et au plafond de pages', async () => {
    const empty = vi.fn().mockResolvedValue({ rows: [], headers: { 'x-has-more': 'true' } })
    expect(await followWindows({ rows: [1], headers: { 'x-has-more': 'true' } }, empty)).toEqual([1])
    expect(empty).toHaveBeenCalledTimes(1)

    const endless = vi.fn().mockResolvedValue({ rows: [0], headers: { 'x-has-more': 'true' } })
    const all = await followWindows({ rows: [0], headers: { 'x-has-more': 'true' } }, endless)
    expect(all).toHaveLength(MAX_FOLLOWED_PAGES)
    expect(endless).toHaveBeenCalledTimes(MAX_FOLLOWED_PAGES - 1)
  })
})
