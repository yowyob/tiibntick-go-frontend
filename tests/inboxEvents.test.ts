import { describe, expect, it, vi } from 'vitest'
import { createSeenTracker } from '@/lib/inboxEvents'

describe('createSeenTracker', () => {
  it('la première lecture ne déclenche rien, ensuite seules les nouvelles non lues comptent', () => {
    const t = createSeenTracker()
    expect(t.fresh([{ id: 'a' }, { id: 'b' }])).toEqual([])
    expect(t.fresh([{ id: 'a' }, { id: 'b' }])).toEqual([])
    expect(t.fresh([{ id: 'c' }, { id: 'a' }, { id: 'd', read: true }]).map((i) => i.id)).toEqual(['c'])
    expect(t.fresh([{ id: 'c' }])).toEqual([])
  })
})

describe('événements de boîte', () => {
  it('diffuse aux écrans abonnés et se désabonne', async () => {
    const target = new EventTarget()
    vi.stubGlobal('window', Object.assign(target, {}))
    vi.stubGlobal('CustomEvent', class extends Event { detail: unknown; constructor(t: string, i?: { detail?: unknown }) { super(t); this.detail = i?.detail } })
    const { announceNewNotifications, onNewNotifications } = await import('@/lib/inboxEvents')
    const cb = vi.fn()
    const stop = onNewNotifications(cb)
    announceNewNotifications([{ id: 'x', linkKind: 'DELIVERY' }])
    expect(cb).toHaveBeenCalledWith({ ids: ['x'], linkKinds: ['DELIVERY'] })
    stop()
    announceNewNotifications([{ id: 'y' }])
    expect(cb).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
})
