import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

let server: http.Server
const calls: Array<{ method: string; url: string; body: any }> = []

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      calls.push({ method: req.method ?? '', url: req.url ?? '', body: raw ? JSON.parse(raw) : undefined })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ id: 'I1', status: 'RESOLVED' }))
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => new Promise<void>((r) => server.close(() => r())))

describe('incidentService — gestion', () => {
  it('résout puis clôt un incident avec l’acteur gestionnaire', async () => {
    vi.resetModules()
    const { resolveIncident, closeIncident } = await import('@/services/incidentService')
    await resolveIncident('I1', { resolvedByActorId: 'M1', resolutionMode: 'MANUAL_ADMIN_OVERRIDE' })
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/v1/incidents/I1/resolve', body: { resolvedByActorId: 'M1', resolutionMode: 'MANUAL_ADMIN_OVERRIDE' } })
    await closeIncident('I1', 'M1')
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/v1/incidents/I1/close?closedByActorId=M1' })
  })
})
