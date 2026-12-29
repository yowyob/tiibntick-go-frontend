import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

/** Faux Core : vrais appels HTTP du service des codes de remise, de la messagerie du colis et du changement de statut. */
let server: http.Server
let origin = ''
const calls: Array<{ method: string; url: string; body: any; headers: http.IncomingHttpHeaders }> = []
const sse: Array<(chunk: string) => void> = []

const REVEAL: Record<string, unknown> = {
  open: { messageId: 'open', deliveryId: 'D1', kind: 'DEPOSIT', state: 'OPEN', code: '482915' },
  done: { messageId: 'done', deliveryId: 'D1', kind: 'DEPOSIT', state: 'DONE', code: null },
}

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const url = req.url ?? ''
      const json = (code: number, body?: unknown, extra: Record<string, string> = {}) => {
        res.writeHead(code, { 'content-type': 'application/json', ...extra })
        res.end(body === undefined ? '' : JSON.stringify(body))
      }
      if (url.startsWith('/api/v1/chat/PARCEL/D1/stream')) {
        calls.push({ method: 'GET', url, body: undefined, headers: req.headers })
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        res.write(': connected\n\n')
        sse.push((c) => res.write(c))
        return
      }
      calls.push({ method: req.method ?? '', url, body: raw ? JSON.parse(raw) : undefined, headers: req.headers })
      if (url.startsWith('/api/v1/parcel-codes/incoming')) {
        const q = new URL(url, 'http://x').searchParams
        const page = Number(q.get('page'))
        const row = (id: string) => ({ deliveryId: id, needId: `N-${id}`, state: 'AT_RELAY', title: `Colis ${id}`, trackingCode: `TNT-${id}`, arrival: { type: 'RELAY_POINT', relayPointId: 'rp-1', label: 'Chez Awa' }, expectedAt: '2026-12-30T10:00:00Z', ownerName: 'Awa Mballa', deliveryCode: 'TO_EXPECT' })
        if (page === 0) return json(200, { items: [row('I1')], page: 0, size: Number(q.get('size')), hasMore: true }, { 'cache-control': 'no-store' })
        if (page === 1) return json(200, { items: [row('I2'), row('I3')], page: 1, size: Number(q.get('size')), hasMore: false }, { 'cache-control': 'no-store' })
        if (page === 9) return json(401, { status: 401, code: 'UNAUTHORIZED' })
        return json(500, { status: 500 })
      }
      if (url === '/api/v1/parcel-codes/N1/parties') {
        return json(200, { deliveryId: 'D1', needId: 'N1', status: 'IN_TRANSIT', myRoles: ['CLIENT'], others: [{ key: 'u-c', role: 'FREELANCER', name: 'Jo Kamga' }] }, { 'cache-control': 'no-store' })
      }
      if (url === '/api/v1/parcel-codes/NONEED/parties') return json(409, { status: 409, code: 'PARCEL_WITHOUT_NEED', message: 'sans besoin' })
      if (url === '/api/v1/parcel-codes/D1/send' && req.method === 'POST') {
        const b = JSON.parse(raw)
        if (!b.remoteAcknowledged) return json(409, { code: 'REMOTE_SEND_NOT_ACKNOWLEDGED' })
        if (b.kind === 'DELIVERY' && b.toUserId === 'u-c') return json(403, { code: 'DELIVERY_CODE_ONLY_FOR_RECIPIENT' })
        return json(200, { messageId: 'm-code', deliveryId: 'D1', with: b.toUserId, kind: b.kind })
      }
      if (url === '/api/v1/parcel-codes/messages/m-code/forward' && req.method === 'POST') {
        const b = JSON.parse(raw)
        return json(200, { messageId: 'm-fwd', deliveryId: 'D1', with: b.toRelayPointId ?? b.toUserId, kind: 'DELIVERY' })
      }
      const reveal = /^\/api\/v1\/parcel-codes\/messages\/([^/?]+)$/.exec(url)
      if (reveal && req.method === 'GET') {
        return REVEAL[reveal[1]] ? json(200, REVEAL[reveal[1]], { 'cache-control': 'no-store' }) : json(403, { code: 'CODE_NOT_YOURS' })
      }
      if (url.startsWith('/api/v1/chat/PARCEL/D1/messages') && req.method === 'GET') {
        return json(200, [
          { id: 'm1', senderId: 'u-c', kind: 'TEXT', content: 'Je suis devant', createdAt: '2026-12-24T10:00:00Z', sender: { id: 'u-c', firstName: 'Jo', lastName: 'K', role: 'FREELANCER' } },
          { id: 'm2', senderId: 'me', kind: 'CODE', content: '[code]', createdAt: '2026-12-24T10:01:00Z', sender: { id: 'me', firstName: 'Awa', lastName: 'N', role: 'CLIENT' } },
          { id: 'm3', senderId: 'me', kind: 'SYSTEM', content: 'Code de retrait transmis par la plateforme.', createdAt: '2026-12-24T10:01:01Z', sender: { id: 'me', firstName: '', lastName: '', role: 'SYSTEM' } },
        ])
      }
      if (url.startsWith('/api/v1/chat/PARCEL/D1/messages') && req.method === 'POST') {
        const b = JSON.parse(raw)
        return json(201, { id: 'm9', senderId: 'me', kind: 'TEXT', content: b.content, createdAt: '2026-12-24T10:02:00Z', sender: { id: 'me', firstName: 'Awa', lastName: 'N', role: 'CLIENT' } })
      }
      if (url.startsWith('/api/v1/chat/PARCEL/D1/read')) return json(200, { marked: 2 })
      if (url.startsWith('/api/v1/chat/PARCEL/D1/threads')) return json(200, [{ with: 'u-c', threadId: 't1', lastMessage: null, unread: 3 }])
      if (url === '/api/v1/deliveries/D1/status' && req.method === 'PATCH') {
        const b = JSON.parse(raw)
        if (b.status === 'AT_RELAY_HUB' && b.confirmationCode === '111111') return json(400, { status: 400, code: 'INVALID_HANDOVER_CODE', message: 'Code invalide' })
        if (b.status === 'AT_RELAY_HUB' && b.confirmationCode === '222222') return json(429, { status: 429, code: 'HANDOVER_CODE_BLOCKED', message: 'Trop de codes incorrects : cette étape est bloquée, réessayez dans 14 minute(s).' })
        if (b.status === 'AT_RELAY_HUB' && b.confirmationCode === '333333') return json(409, { status: 409, code: 'NOT_DESTINATION_RELAY' })
        if (b.status === 'AT_RELAY_HUB' && b.confirmationCode === '444444') return json(403, { status: 403, code: 'IDENTITY_REQUIRED', scope: 'DELIVERY' })
        if (b.status === 'IN_TRANSIT' && !b.confirmationCode) return res.writeHead(400).end()
        return json(200, { id: 'D1', status: b.status, tarif: 1000 })
      }
      json(404)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.TNT_CORE_URL = origin
  const realFetch = globalThis.fetch
  vi.stubGlobal('fetch', (input: any, init?: any) =>
    realFetch(typeof input === 'string' ? input.replace(/^\/api\/core-gateway/, origin) : input, init))
})

afterAll(() => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()) }))

const until = async (cond: () => boolean, ms = 4000) => {
  const t0 = Date.now()
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 10))
  }
}

describe('parcelCodeService', () => {
  it('colis à recevoir : page demandée et taille dans la requête, jamais mise en cache, une page courte avec hasMore reste suivie', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelCodeService')
    const first = await s.listIncomingParcels(0, 20)
    expect(calls.at(-1)).toMatchObject({ method: 'GET', url: '/api/v1/parcel-codes/incoming?page=0&size=20' })
    expect(calls.at(-1)?.headers['cache-control']).toBe('no-store')
    expect(first).toMatchObject({ page: 0, size: 20, hasMore: true })
    expect(first.items).toHaveLength(1)
    expect(first.items[0]).toMatchObject({ deliveryId: 'I1', state: 'AT_RELAY', deliveryCode: 'TO_EXPECT', arrival: { type: 'RELAY_POINT', label: 'Chez Awa' } })
    const second = await s.listIncomingParcels(first.page + 1)
    expect(calls.at(-1)?.url).toBe('/api/v1/parcel-codes/incoming?page=1&size=20')
    expect(second.items.map((i) => i.deliveryId)).toEqual(['I2', 'I3'])
    expect(second.hasMore).toBe(false)
  })

  it('colis à recevoir : un refus (401) ou une panne (500) remonte tel quel, sans rejeu automatique', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelCodeService')
    const before = calls.length
    await expect(s.listIncomingParcels(9, 20)).rejects.toMatchObject({ response: { status: 401 } })
    expect(calls.length - before).toBe(1)
    await expect(s.listIncomingParcels(5, 20)).rejects.toMatchObject({ response: { status: 500 } })
  })

  it('lit les interlocuteurs d’un colis (id de besoin accepté) et l’identifiant de livraison', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelCodeService')
    const p = await s.getParcelParties('N1')
    expect(p).toMatchObject({ deliveryId: 'D1', myRoles: ['CLIENT'] })
    expect(p.others[0]).toEqual({ key: 'u-c', role: 'FREELANCER', name: 'Jo Kamga' })
    expect(calls.at(-1)?.headers['cache-control']).toBe('no-store')
  })

  it('une livraison sans besoin est refusée en 409 PARCEL_WITHOUT_NEED (l’entrée sera masquée)', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelCodeService')
    const { isParcelChatUnavailable } = await import('@/lib/parcelCodes')
    const e = await s.getParcelParties('NONEED').catch((x) => x)
    expect(isParcelChatUnavailable(e)).toBe(true)
  })

  it('envoie un code avec l’accusé d’avertissement, vers une personne', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelCodeService')
    const sent = await s.sendParcelCode('D1', { kind: 'PICKUP', toUserId: 'u-c', remoteAcknowledged: true })
    expect(sent).toMatchObject({ messageId: 'm-code', kind: 'PICKUP' })
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/v1/parcel-codes/D1/send', body: { kind: 'PICKUP', toUserId: 'u-c', remoteAcknowledged: true } })
  })

  it('sans confirmation le Core répond 409 REMOTE_SEND_NOT_ACKNOWLEDGED, dit lisiblement', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelCodeService')
    const { parcelCodeErrorKey } = await import('@/lib/parcelCodes')
    const e = await s.sendParcelCode('D1', { kind: 'PICKUP', toUserId: 'u-c', remoteAcknowledged: false }).catch((x) => x)
    expect(parcelCodeErrorKey(e)).toBe('parcel.err.remote_not_acknowledged')
  })

  it('le code de livraison au livreur : 403 DELIVERY_CODE_ONLY_FOR_RECIPIENT', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelCodeService')
    const { parcelCodeErrorKey } = await import('@/lib/parcelCodes')
    const e = await s.sendParcelCode('D1', { kind: 'DELIVERY', toUserId: 'u-c', remoteAcknowledged: true }).catch((x) => x)
    expect(parcelCodeErrorKey(e)).toBe('parcel.err.delivery_code_only_recipient')
  })

  it('transfère le code reçu vers un guichet (toRelayPointId)', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelCodeService')
    const sent = await s.forwardParcelCode('m-code', { toRelayPointId: 'rp-1', remoteAcknowledged: true })
    expect(sent.with).toBe('rp-1')
    expect(calls.at(-1)).toMatchObject({ url: '/api/v1/parcel-codes/messages/m-code/forward', body: { toRelayPointId: 'rp-1', remoteAcknowledged: true } })
  })

  it('lit un code : étape ouverte → code ; étape terminée → pas de code ; jamais mis en cache', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelCodeService')
    const open = await s.revealParcelCode('open')
    expect(open).toMatchObject({ state: 'OPEN', kind: 'DEPOSIT', code: '482915' })
    expect(calls.at(-1)?.headers['cache-control']).toBe('no-store')
    const done = await s.revealParcelCode('done')
    expect(done).toMatchObject({ state: 'DONE', code: null })
    await expect(s.revealParcelCode('autre')).rejects.toMatchObject({ response: { status: 403 } })
  })

  it('la lecture d’un code n’est jamais écrite dans un stockage du navigateur', async () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: (k: string, v: string) => void store.set(`s:${k}`, v), removeItem: () => {} })
    vi.resetModules()
    const s = await import('@/services/parcelCodeService')
    await s.revealParcelCode('open')
    expect([...store.values()].join('|')).not.toContain('482915')
    delete (globalThis as any).localStorage
    delete (globalThis as any).sessionStorage
  })
})

describe('parcelChatService', () => {
  it('liste une conversation par paire (with), codes masqués et trace de la plateforme à part', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelChatService')
    const list = await s.listParcelMessages('D1', 'u-c')
    expect(calls.at(-1)?.url).toBe('/api/v1/chat/PARCEL/D1/messages?with=u-c')
    expect(list.map((m) => m.kind)).toEqual(['TEXT', 'CODE', 'SYSTEM'])
    expect(list[1].content).toBe('[code]')
    expect(list[0].sender.userType).toBe('LIVREUR')
  })

  it('envoie un message à une paire, marque lu, résume les non-lus', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelChatService')
    const sent = await s.postParcelMessage('D1', 'u-c', 'Bonjour')
    expect(sent.content).toBe('Bonjour')
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/v1/chat/PARCEL/D1/messages?with=u-c', body: { content: 'Bonjour' } })
    expect(await s.markParcelRead('D1', 'u-c')).toBe(2)
    expect(await s.listParcelThreads('D1')).toEqual([{ with: 'u-c', unread: 3 }])
  })

  it('suit le flux en direct de la paire et normalise un message CODE', async () => {
    vi.resetModules()
    const s = await import('@/services/parcelChatService')
    const events: any[] = []
    const stop = s.openParcelStream('D1', 'u-c', () => 'tok', (e) => events.push(e))
    await until(() => sse.length > 0)
    expect(calls.at(-1)?.url).toBe('/api/v1/chat/PARCEL/D1/stream?with=u-c')
    expect(calls.at(-1)?.headers.authorization).toBe('Bearer tok')
    sse.at(-1)!(`event: message\ndata: ${JSON.stringify({ type: 'message', message: { id: 'm7', senderId: 'u-c', kind: 'CODE', content: '999999', createdAt: '2026-12-24T10:05:00Z', sender: { id: 'u-c', role: 'FREELANCER' } } })}\n\n`)
    await until(() => events.length > 0)
    expect(events[0].message).toMatchObject({ id: 'm7', kind: 'CODE', content: '[code]' })
    stop()
  })
})

describe('changement de statut avec un code (flux du livreur)', () => {
  it('envoie le code de dépôt avec le statut AT_RELAY_HUB et le point relais', async () => {
    vi.resetModules()
    const { setDeliveryStatus } = await import('@/services/deliveryLifecycle')
    await setDeliveryStatus('D1', 'AT_RELAY_HUB', { confirmationCode: '123456', relayPointId: 'R1' })
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', body: { status: 'AT_RELAY_HUB', confirmationCode: '123456', relayPointId: 'R1' } })
  })

  it.each([
    ['111111', 'INVALID', 'parcel.handover.err_invalid'],
    ['333333', 'NOT_DESTINATION_RELAY', 'parcel.handover.err_not_destination'],
    ['444444', 'IDENTITY_REQUIRED', 'parcel.handover.err_identity'],
  ])('refus du code %s → %s', async (code, kind, key) => {
    vi.resetModules()
    const { setDeliveryStatus } = await import('@/services/deliveryLifecycle')
    const { readHandoverProblem, handoverProblemKey } = await import('@/lib/parcelCodes')
    const e = await setDeliveryStatus('D1', 'AT_RELAY_HUB', { confirmationCode: code }).catch((x) => x)
    const p = readHandoverProblem(e, { codeSent: true })
    expect(p?.kind).toBe(kind)
    expect(handoverProblemKey(p!)).toBe(key)
  })

  it('trop d’essais : 429 bloqué, durée annoncée, jamais rangé en file hors-ligne', async () => {
    vi.resetModules()
    const { setDeliveryStatus } = await import('@/services/deliveryLifecycle')
    const { readHandoverProblem } = await import('@/lib/parcelCodes')
    const { isTransportError } = await import('@/lib/offlineQueue')
    const e = await setDeliveryStatus('D1', 'AT_RELAY_HUB', { confirmationCode: '222222' }).catch((x) => x)
    expect(readHandoverProblem(e, { codeSent: true })).toEqual({ kind: 'BLOCKED', retryAfterSeconds: 14 * 60 })
    expect(isTransportError(e)).toBe(false)
  })

  it('reprise depuis un relais sans code : 400 sans corps = code manquant', async () => {
    vi.resetModules()
    const { setDeliveryStatus } = await import('@/services/deliveryLifecycle')
    const { readHandoverProblem } = await import('@/lib/parcelCodes')
    const e = await setDeliveryStatus('D1', 'IN_TRANSIT', {}).catch((x) => x)
    expect(readHandoverProblem(e)).toEqual({ kind: 'MISSING' })
  })

  it('le blocage n’est pas rejoué : l’opération hors-ligne n’est pas créée (un seul PATCH émis)', async () => {
    vi.resetModules()
    const before = calls.filter((c) => c.method === 'PATCH').length
    const { createOfflineDeliveries } = await import('@/services/offlineDeliveries')
    const queued: unknown[] = []
    const store: any = { put: async (o: unknown) => void queued.push(o), all: async () => [], remove: async () => {}, putBlob: async () => {}, getBlob: async () => null, removeBlob: async () => {} }
    const offline = createOfflineDeliveries({ store, userId: 'u', deviceId: 'd' })
    await expect(offline.submit('D1', 'AT_RELAY_HUB', { confirmationCode: '222222' })).rejects.toMatchObject({ response: { status: 429 } })
    expect(queued).toHaveLength(0)
    expect(calls.filter((c) => c.method === 'PATCH').length - before).toBe(1)
  })
})
