import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { NextRequest } from 'next/server'

/** Faux Core : un flux SSE qui n'est jamais fermé, et un JSON envoyé en plusieurs morceaux. */
let server: http.Server
const open: http.ServerResponse[] = []
beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/sse') {
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      res.write('data: {"status":"IN_TRANSIT"}\n\n')
      open.push(res) // jamais terminé
      return
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.write('[{"a":1},')
    setTimeout(() => res.end('{"a":2}]'), 50)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  open.forEach((r) => r.end())
  return new Promise<void>((r) => server.close(() => r()))
})

describe('proxyToCore : flux et corps en plusieurs morceaux', () => {
  it('un flux SSE est relayé au fil de l\'eau (la réponse arrive avant la fin du flux)', async () => {
    vi.resetModules()
    const { proxyToCore } = await import('@/lib/server/core-proxy')
    const res = await proxyToCore(new NextRequest('http://localhost/api/core-gateway/sse'), '/sse')
    const reader = res.body!.getReader()
    const first = await reader.read()
    expect(new TextDecoder().decode(first.value)).toContain('IN_TRANSIT')
    await reader.cancel()
  })

  it('un JSON envoyé en plusieurs morceaux arrive entier et valide', async () => {
    vi.resetModules()
    const { proxyToCore } = await import('@/lib/server/core-proxy')
    const res = await proxyToCore(new NextRequest('http://localhost/api/core-gateway/json'), '/json')
    expect(await res.json()).toEqual([{ a: 1 }, { a: 2 }])
  })
})
