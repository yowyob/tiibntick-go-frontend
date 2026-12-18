import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openAuthedEventStream } from '@/lib/authedEventStream'

/** A stream that opens fine and is closed by the server right away, the way a broken sink or a proxy does. */
function closedAtOnce() {
  return new Response(new ReadableStream({ start: (c) => c.close() }), {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  })
}

describe('openAuthedEventStream', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('backs off when the server keeps closing the stream right after opening it', async () => {
    const fetchMock = vi.fn(async () => closedAtOnce())
    vi.stubGlobal('fetch', fetchMock)
    const stop = openAuthedEventStream('/s', () => 'tok', () => {})

    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(3999)
    expect(fetchMock).toHaveBeenCalledTimes(1) // first wait is longer than the old fixed 2 s
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(7999)
    expect(fetchMock).toHaveBeenCalledTimes(2) // and keeps growing
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    stop()
  })

  it('delivers the data of a received event and sends the bearer token', async () => {
    const body = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(': connected\n\nevent: notification\ndata: {"a":1}\n\n'))
        c.close()
      },
    })
    const fetchMock = vi.fn(async () => new Response(body, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const received: string[] = []
    const stop = openAuthedEventStream('/s', () => ' tok ', (d) => received.push(d))
    await vi.advanceTimersByTimeAsync(0)
    expect(received).toEqual(['{"a":1}'])
    expect((fetchMock.mock.calls[0] as any)[1].headers.Authorization).toBe('Bearer tok')
    stop()
  })
})
