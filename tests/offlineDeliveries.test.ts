import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { createMemoryStore, pending } from '@/lib/offlineQueue'

/** Faux Core : on peut le « couper » (connexion fermée sans réponse = hors-ligne) ou le faire refuser. */
let server: http.Server
let down = false
let pushStatus = 200
let evidenceDown = false
const log: Array<{ method: string; url: string; headers: http.IncomingHttpHeaders; body: string }> = []
let pushBodies: any[] = []
let evidenceCount = 0

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      if (down) return req.socket.destroy()
      const body = Buffer.concat(chunks).toString('utf8')
      log.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body })
      const json = (code: number, b?: unknown) => {
        res.writeHead(code, { 'content-type': 'application/json' })
        res.end(b === undefined ? '' : JSON.stringify(b))
      }
      if (req.method === 'PATCH' && req.url === '/api/v1/deliveries/D1/status') {
        const b = JSON.parse(body)
        if (b.status === 'PICKED_UP' && b.confirmationCode !== '123456') return json(400, { message: 'Invalid code' })
        return json(200, { id: 'D1', status: b.status, tarif: 1000 })
      }
      if (req.method === 'PATCH' && req.url === '/api/v1/deliveries/D2/status') {
        res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '754' })
        return void res.end(JSON.stringify({ status: 429, code: 'HANDOVER_CODE_BLOCKED', message: 'réessayez dans 13 minute(s).', retryAfterSeconds: 754 }))
      }
      if (req.method === 'POST' && req.url?.startsWith('/api/v1/media/evidence')) {
        if (evidenceDown) return req.socket.destroy()
        evidenceCount++
        return json(201, { fileId: `00000000-0000-0000-0000-00000000000${evidenceCount}` })
      }
      if (req.method === 'POST' && req.url === '/api/v1/deliveries/D1/proofs') return json(201, { id: 'p1', ...JSON.parse(body) })
      if (req.method === 'POST' && req.url === '/api/v1/sync/push') {
        if (pushStatus !== 200) return json(pushStatus, { message: 'X-User-Id does not match the authenticated user' })
        const b = JSON.parse(body)
        pushBodies.push(b)
        return json(200, { sessionId: 's', operationsSubmitted: b.operations.length, operationsApplied: b.operations.length, conflictsDetected: 0, conflictsResolved: 0, discarded: 0, conflicts: [], newSyncToken: 't1' })
      }
      json(404)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()) }))

beforeEach(() => { evidenceDown = false; down = false; pushStatus = 200; log.length = 0; pushBodies = []; evidenceCount = 0 })

async function make(userId = 'U1', extra: Record<string, unknown> = {}) {
  vi.resetModules()
  const { createOfflineDeliveries } = await import('@/services/offlineDeliveries')
  const store = createMemoryStore()
  let n = 0
  return { store, api: createOfflineDeliveries({ store, userId, deviceId: 'phone-1', newId: () => `id-${++n}`, ...extra } as any) }
}

const photo = () => new Blob(['jpegbytes'], { type: 'image/jpeg' })

describe('offlineDeliveries — coffre des preuves', () => {
  it('sans code, une preuve hors ligne n’est pas gardée : rien n’est mis en file et le refus est expliqué', async () => {
    const { api, store } = await make('U1', { ensureProofVault: async () => false })
    down = true
    await expect(api.submit('D1', 'DELIVERED', { confirmationCode: '654321' }, [{ kind: 'DELIVERY_PHOTO', blob: photo() }])).rejects.toMatchObject({ name: 'ProofVaultDeclinedError' })
    expect(await pending(store)).toEqual([])
  })

  it('un statut sans preuve ne demande jamais de code', async () => {
    let asked = 0
    const { api } = await make('U1', { ensureProofVault: async () => { asked++; return true } })
    down = true
    expect(await api.submit('D1', 'DELIVERED', { confirmationCode: '654321' })).toEqual({ queued: true })
    expect(asked).toBe(0)
  })

  it('avec le code, la preuve est gardée', async () => {
    const { api, store } = await make('U1', { ensureProofVault: async () => true })
    down = true
    expect(await api.submit('D1', 'DELIVERED', { confirmationCode: '654321' }, [{ kind: 'DELIVERY_PHOTO', blob: photo() }])).toEqual({ queued: true })
    expect(await api.proofCount()).toBe(1)
    expect((await pending(store))[0].payload.proofs).toHaveLength(1)
  })
})

describe('offlineDeliveries', () => {
  it('en ligne : le statut passe directement, les preuves sont téléversées et rattachées', async () => {
    const { api, store } = await make()
    const r = await api.submit('D1', 'PICKED_UP', { confirmationCode: '123456' }, [{ kind: 'PICKUP_PHOTO', blob: photo(), note: 'colis scellé' }])
    expect(r).toMatchObject({ queued: false, delivery: { status: 'PICKED_UP' }, proofsPending: 0 })
    expect(await pending(store)).toEqual([])
    const proofCall = log.find((l) => l.url === '/api/v1/deliveries/D1/proofs')!
    expect(JSON.parse(proofCall.body)).toMatchObject({ kind: 'PICKUP_PHOTO', note: 'colis scellé', fileId: expect.stringMatching(/^0000/) })
    expect(log.some((l) => l.url.startsWith('/api/v1/media/evidence') && l.body.includes('jpegbytes'))).toBe(true)
  })

  it('en ligne, la clôture (DELIVERED) part APRÈS ses preuves : le Core les lit pour les garder et pour exiger une preuve', async () => {
    const { api, store } = await make()
    const r = await api.submit('D1', 'DELIVERED', { confirmationCode: '654321' }, [{ kind: 'DELIVERY_PHOTO', blob: photo() }])
    expect(r).toMatchObject({ queued: false, delivery: { status: 'DELIVERED' }, proofsPending: 0 })
    const order = log.filter((l) => l.url === '/api/v1/deliveries/D1/proofs' || l.url === '/api/v1/deliveries/D1/status').map((l) => l.url.split('/').pop())
    expect(order).toEqual(['proofs', 'status'])
    expect(await pending(store)).toEqual([])
  })

  it('réseau perdu pendant l’envoi des preuves d’une clôture : tout est rangé dans la file, rien n’est clôturé', async () => {
    const { api, store } = await make()
    evidenceDown = true
    const r = await api.submit('D1', 'DELIVERED', { confirmationCode: '654321' }, [{ kind: 'DELIVERY_PHOTO', blob: photo() }])
    expect(r).toEqual({ queued: true })
    expect(log.some((l) => l.url === '/api/v1/deliveries/D1/status')).toBe(false)
    expect((await pending(store)).length).toBe(1)
  })

  it('un refus du Core (code invalide) remonte tout de suite et ne met rien en file', async () => {
    const { api, store } = await make()
    await expect(api.submit('D1', 'PICKED_UP', { confirmationCode: '000000' })).rejects.toMatchObject({ response: { status: 400 } })
    expect(await pending(store)).toEqual([])
  })

  it('un blocage après trop de codes faux (429 HANDOVER_CODE_BLOCKED) remonte tout de suite : jamais rangé en file, jamais rejoué', async () => {
    const { api, store } = await make()
    const before = log.length
    await expect(api.submit('D2', 'DELIVERED', { confirmationCode: '111111' })).rejects.toMatchObject({
      response: { status: 429, data: { code: 'HANDOVER_CODE_BLOCKED', retryAfterSeconds: 754 } },
    })
    expect(await pending(store)).toEqual([])
    expect(log.length - before).toBe(1) // une seule tentative, aucun rejeu
    expect(log.filter((l) => l.url === '/api/v1/sync/push')).toEqual([])
  })

  it('hors-ligne : l’action est rangée avec ses fichiers, puis envoyée au retour du réseau', async () => {
    const { api, store } = await make('U1')
    down = true
    const taken = Date.now() - 60_000 // une preuve de plus de 72 h serait supprimée avant l'envoi (D-256)
    const r = await api.submit('D1', 'DELIVERED', { confirmationCode: '654321' }, [
      { kind: 'DELIVERY_PHOTO', blob: photo(), capturedAtMs: taken },
      { kind: 'SIGNATURE', blob: new Blob(['sig'], { type: 'image/png' }) },
    ])
    expect(r).toEqual({ queued: true })
    expect(await api.pendingCount()).toBe(1)
    expect((await api.flush()).status).toBe('offline')       // toujours coupé
    expect(await api.pendingCount()).toBe(1)

    down = false
    const flushed = await api.flush()
    expect(flushed).toMatchObject({ status: 'synced', sent: 1, applied: 1, refused: 0 })
    expect(await api.pendingCount()).toBe(0)

    const push = log.find((l) => l.url === '/api/v1/sync/push')!
    expect(push.headers['x-user-id']).toBe('U1')
    expect(push.headers['x-device-id']).toBe('phone-1')
    const op = pushBodies[0].operations[0]
    expect(op).toMatchObject({ type: 'DELIVERY_CONFIRMATION', aggregateType: 'DELIVERY', aggregateId: 'D1', sequenceNumber: 1 })
    const payload = JSON.parse(op.payload)
    expect(payload).toMatchObject({ status: 'DELIVERED', confirmationCode: '654321' })
    expect(payload.proofs).toHaveLength(2)
    expect(payload.proofs[0]).toMatchObject({ kind: 'DELIVERY_PHOTO', capturedAt: taken, fileId: expect.stringMatching(/^0000/) })
    expect(evidenceCount).toBe(2)
  })

  it('plusieurs actions hors-ligne partent en un seul envoi, dans l’ordre', async () => {
    const { api } = await make()
    down = true
    await api.submit('D1', 'PICKED_UP', { confirmationCode: '123456' })
    await api.submit('D1', 'IN_TRANSIT')
    await api.submit('D1', 'DELIVERED', { confirmationCode: '654321' })
    down = false
    expect(await api.flush()).toMatchObject({ status: 'synced', sent: 3 })
    expect(pushBodies).toHaveLength(1)
    expect(pushBodies[0].operations.map((o: any) => [o.sequenceNumber, JSON.parse(o.payload).status]))
      .toEqual([[1, 'PICKED_UP'], [2, 'IN_TRANSIT'], [3, 'DELIVERED']])
  })

  it('un envoi concurrent est partagé : la file n’est jamais poussée deux fois en parallèle', async () => {
    const { api } = await make()
    down = true
    await api.submit('D1', 'IN_TRANSIT')
    down = false
    const [a, b] = await Promise.all([api.flush(), api.flush()])
    expect(a).toBe(b)
    expect(pushBodies).toHaveLength(1)
  })

  it('le réseau lâche après le statut : seules les preuves restantes sont mises en file, sans rejouer le code OTP', async () => {
    const { api, store } = await make()
    evidenceDown = true // le statut passe, mais l'envoi des fichiers échoue (réseau instable)
    const r = await api.submit('D1', 'PICKED_UP', { confirmationCode: '123456' }, [{ kind: 'PICKUP_PHOTO', blob: photo() }])
    expect(r).toMatchObject({ queued: false, delivery: { status: 'PICKED_UP' }, proofsPending: 1 })
    const ops = await pending(store)
    expect(ops).toHaveLength(1)
    expect(ops[0].payload).toMatchObject({ status: 'PICKED_UP', confirmationCode: undefined })
    expect(ops[0].payload.proofs).toHaveLength(1)

    evidenceDown = false
    expect(await api.flush()).toMatchObject({ status: 'synced', sent: 1 })
    expect(JSON.parse(pushBodies[0].operations[0].payload).proofs[0]).toMatchObject({ kind: 'PICKUP_PHOTO', fileId: expect.stringMatching(/^0000/) })
  })

  it('refus global du Core (403) : l’échec est compté, puis l’action est signalée comme bloquée', async () => {
    const { api } = await make('U1')
    down = true
    await api.submit('D1', 'IN_TRANSIT')
    down = false
    pushStatus = 403
    for (let i = 0; i < 5; i++) expect(await api.flush()).toMatchObject({ status: 'rejected', error: expect.stringContaining('X-User-Id') })
    expect(await api.stuckCount()).toBe(1)
    expect(await api.flush()).toEqual({ status: 'idle' })
    expect(await api.discardStuck()).toBe(1)
    expect(await api.pendingCount()).toBe(0)
  })

  it('le code rangé hors ligne disparaît de l’appareil dès l’envoi, même refusé par le Core', async () => {
    const { api, store } = await make()
    down = true
    await api.submit('D1', 'PICKED_UP', { confirmationCode: '123456' })
    expect(JSON.stringify(await pending(store))).toContain('123456')
    down = false
    expect((await api.flush()).status).toBe('synced')
    expect(JSON.stringify(await store.all())).not.toContain('123456')
  })

  it('un code gardé trop longtemps ou dans une opération abandonnée est effacé, l’opération reste', async () => {
    const { api, store } = await make()
    down = true
    await api.submit('D1', 'PICKED_UP', { confirmationCode: '123456' })
    await api.submit('D1', 'DELIVERED', { confirmationCode: '654321' })
    const ops = await pending(store)
    await store.put({ ...ops[0], localTimestampMs: Date.now() - 73 * 3_600_000 })   // trop ancienne
    await store.put({ ...ops[1], attempts: 5 })                                       // abandonnée
    await api.expire()
    const left = await pending(store)
    expect(left).toHaveLength(2)
    expect(JSON.stringify(left)).not.toContain('123456')
    expect(JSON.stringify(left)).not.toContain('654321')
    expect(left[0].payload.status).toBe('PICKED_UP')
  })

  it('rejouer la même file (réponse perdue) renvoie les mêmes identifiants d’opération', async () => {
    const { api, store } = await make()
    down = true
    await api.submit('D1', 'IN_TRANSIT')
    down = false
    const before = (await pending(store)).map((o) => o.id)
    pushStatus = 503   // le Core a peut-être appliqué mais la réponse ne revient pas
    expect((await api.flush()).status).toBe('offline')
    pushStatus = 200
    await api.flush()
    expect(pushBodies[0].operations.map((o: any) => o.id)).toEqual(before)
  })
})
