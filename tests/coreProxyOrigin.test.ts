import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { NextRequest } from 'next/server'

/** Faux Core qui se comporte comme le vrai : 403 vide si la requête porte un Origin. */
let server: http.Server
beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.headers.origin) {
      res.writeHead(403)
      return res.end()
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ auth: req.headers.authorization ?? null, referer: req.headers.referer ?? null }))
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('proxyToCore : en-têtes du navigateur', () => {
  it("n'envoie ni Origin ni Referer au Core (PUT photo / langue) mais garde Authorization", async () => {
    vi.resetModules()
    const { proxyToCore } = await import('@/lib/server/core-proxy')
    const req = new NextRequest('http://localhost:3000/api/core-gateway/x', {
      method: 'PUT',
      body: '{}',
      headers: { origin: 'http://localhost:3000', referer: 'http://localhost:3000/user', authorization: 'Bearer abc', 'content-type': 'application/json' },
    })
    const res = await proxyToCore(req, '/x')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ auth: 'Bearer abc', referer: null })
  })
})
