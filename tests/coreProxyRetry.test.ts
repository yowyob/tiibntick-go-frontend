import { describe, it, expect, vi } from 'vitest'
import { sendWithRetry } from '@/lib/server/core-proxy'

const ok = () => new Response('ok', { status: 200 })

describe('sendWithRetry', () => {
  it('replays a GET once after a connection failure', async () => {
    const send = vi.fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(ok())
    const res = await sendWithRetry(send, 'GET', 1)
    expect(res.status).toBe(200)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('gives up after the second failure', async () => {
    const send = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    await expect(sendWithRetry(send, 'GET', 1)).rejects.toThrow('fetch failed')
    expect(send).toHaveBeenCalledTimes(2)
  })

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('never replays a %s', async (method) => {
    const send = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    await expect(sendWithRetry(send, method, 1)).rejects.toThrow()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('does not retry when the Core answered, whatever the status', async () => {
    const send = vi.fn().mockResolvedValue(new Response('nope', { status: 502 }))
    const res = await sendWithRetry(send, 'GET', 1)
    expect(res.status).toBe(502)
    expect(send).toHaveBeenCalledTimes(1)
  })
})
