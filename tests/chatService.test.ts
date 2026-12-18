import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

/** Faux Core : vrais appels HTTP du service de messagerie, y compris le flux SSE. */
let server: http.Server
let origin = ''
const calls: Array<{ method: string; url: string; body: any; auth?: string }> = []
const sseWrites: Array<(chunk: string) => void> = []
let sseHits = 0
let sseStatus = 200

const message = (id: string, content: string) => ({
  id, announcementId: 'A1', senderId: 'c1', content, createdAt: '2026-11-11T10:00:00Z', readAt: null,
  sender: { id: 'c1', firstName: 'Awa', lastName: 'N', userType: 'CLIENT' },
})

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const url = req.url ?? ''
      const json = (code: number, body?: unknown) => {
        res.writeHead(code, { 'content-type': 'application/json' })
        res.end(body === undefined ? '' : JSON.stringify(body))
      }
      if (url.startsWith('/api/announcements/A1/chat/stream')) {
        calls.push({ method: 'GET', url, body: undefined, auth: req.headers.authorization })
        sseHits++
        if (sseStatus !== 200) return json(sseStatus)
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        res.write(': connected\n\n')
        sseWrites.push((c) => res.write(c))
        return
      }
      calls.push({ method: req.method ?? '', url, body: raw ? JSON.parse(raw) : undefined })
      // tnt-chat-core : ce que le module Go-Freelancer n'expose pas.
      if (url.startsWith('/api/v1/chat/NEGOTIATION/A1/messages') && req.method === 'GET') {
        return json(200, [{ id: 'm1', replyToId: 'm0', editedAt: '2026-11-11T10:05:00Z', pinned: true, removed: false, attachments: [{ fileRef: 'f1', fileName: 'a.pdf', mimeType: 'application/pdf', sizeBytes: 10 }], reactions: { '👍': 2 } }])
      }
      if (url.startsWith('/api/v1/chat/NEGOTIATION/A1/messages') && req.method === 'POST') {
        const b = JSON.parse(raw)
        if (b.content === 'fermé') return json(409)
        return json(201, { id: 'm5', senderId: 'c1', content: b.content, createdAt: '2026-11-11T10:00:00Z', replyToId: b.replyTo ?? null, attachments: b.attachments ?? [], sender: { id: 'c1', firstName: 'Awa', lastName: 'N', role: 'CLIENT' } })
      }
      if (url.startsWith('/api/v1/chat/messages/m1/reaction')) return json(200, { present: true })
      if (url.startsWith('/api/v1/chat/messages/m1/report')) return json(raw.includes('deja') ? 409 : 201)
      if (url.startsWith('/api/v1/chat/messages/m1')) return json(204)
      if (url.startsWith('/api/v1/chat/NEGOTIATION/A1/mute') || url.startsWith('/api/v1/chat/NEGOTIATION/A1/archive') || url.startsWith('/api/v1/chat/blocks/')) return json(204)
      if (url === '/api/v1/chat/blocks') return json(200, ['u9'])
      if (url === '/api/v1/chat/unread-count') return json(200, { count: 4 })
      if (url.startsWith('/api/v1/chat/inbox')) {
        res.setHeader('X-Total-Count', '7')
        return json(200, [{ conversationId: 'cv1', contextType: 'NEGOTIATION', contextId: 'A1', status: 'OPEN', lastMessageAt: '2026-11-11T10:00:00Z', lastMessage: { content: 'Salut', removed: false }, unread: 2 }])
      }
      if (req.method === 'GET' && url.startsWith('/api/announcements/A1/chat/threads')) {
        return json(200, [{ deliveryPersonId: 'p1', lastMessage: message('m9', 'ok'), unread: 2 }])
      }
      if (req.method === 'GET' && url.startsWith('/api/announcements/A1/chat')) return json(200, [message('m1', 'Bonjour')])
      if (req.method === 'POST' && url.startsWith('/api/announcements/A1/chat/read')) return json(200, { marked: 3 })
      if (req.method === 'POST' && url.startsWith('/api/announcements/A1/chat/typing')) return json(204)
      if (req.method === 'POST' && url.startsWith('/api/announcements/A1/chat')) {
        const b = JSON.parse(raw)
        if (b.content === 'refusé') return json(403)
        if (b.content === 'fermé') return json(409)
        if (b.content === 'vite') return json(429)
        if (b.content === 'vide') return json(400)
        if (b.content === 'panne') return json(500)
        return json(201, message('m2', b.content))
      }
      json(404)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.TNT_CORE_URL = origin
  // Dans le navigateur le flux passe par `/api/core-gateway/...` (même origine) : on le réécrit vers le faux Core.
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

describe('chatService REST', () => {
  it('liste, envoie, marque lu, signale la saisie et résume les conversations', async () => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    const list = await s.listChatMessages('A1', 'p1')
    expect(list[0].content).toBe('Bonjour')
    expect(calls.at(-1)?.url).toBe('/api/announcements/A1/chat?deliveryPersonId=p1')

    const sent = await s.postChatMessage('A1', 'Salut', 'p1')
    expect(sent.id).toBe('m2')
    expect(calls.at(-1)).toMatchObject({ method: 'POST', body: { content: 'Salut' } })

    expect(await s.markChatRead('A1', 'p1')).toBe(3)
    await s.sendChatTyping('A1', 'p1')
    expect(calls.at(-1)?.url).toBe('/api/announcements/A1/chat/typing?deliveryPersonId=p1')

    const threads = await s.listChatThreads('A1')
    expect(threads[0]).toMatchObject({ deliveryPersonId: 'p1', unread: 2 })
  })

  it("côté livreur, aucun deliveryPersonId n'est envoyé", async () => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    await s.listChatMessages('A1')
    expect(calls.at(-1)?.url).toBe('/api/announcements/A1/chat')
  })

  it('propage le refus du Core (participant non autorisé)', async () => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    await expect(s.postChatMessage('A1', 'refusé')).rejects.toMatchObject({ response: { status: 403 } })
  })
})

describe('chatService : raison lisible de chaque refus du Core', () => {
  it.each([
    ['refusé', 'chat.err.forbidden', true],
    ['fermé', 'chat.err.closed', true],
    ['vite', 'chat.err.rate', false],
    ['vide', 'chat.err.invalid', true],
    ['panne', 'chat.err.generic', false],
  ])('« %s » → %s', async (content, key, final) => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    const { describeChatError, isFinalChatError } = await import('@/lib/chat')
    const err = await s.postChatMessage('A1', content).then(() => null, (e) => e)
    expect(describeChatError(err)).toBe(key)
    expect(isFinalChatError(describeChatError(err))).toBe(final)
  })

  it('un serveur injoignable est dit « hors ligne » et un nouvel essai reste proposé', async () => {
    const { describeChatError, isFinalChatError } = await import('@/lib/chat')
    expect(describeChatError(new Error('Network Error'))).toBe('chat.err.offline')
    expect(isFinalChatError('chat.err.offline')).toBe(false)
  })
})

describe('chatService SSE', () => {
  it("s'authentifie, décode les trames réelles et ignore commentaires et bruit", async () => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    const events: any[] = []
    const statuses: string[] = []
    sseWrites.length = 0
    const stop = s.openChatStream('A1', 'p1', () => 'tok123', (e) => events.push(e), (st) => statuses.push(st))
    await until(() => sseWrites.length === 1)
    expect(calls.at(-1)?.auth).toBe('Bearer tok123')
    expect(calls.at(-1)?.url).toBe('/api/announcements/A1/chat/stream?deliveryPersonId=p1')

    const write = sseWrites[0]
    write(`event: message\ndata: ${JSON.stringify({ type: 'message', message: message('m5', 'En direct') })}\n\n`)
    write(': keep-alive\n\n')
    write('event: typing\ndata: {"type":"typing","actorId":"d1"}\n\n')
    write('data: garbage\n\n')
    // une trame coupée en deux paquets TCP
    write('event: read\ndata: {"type":"read","actorId":"d1",')
    write('"readAt":"2026-11-11T10:05:00Z"}\n\n')

    await until(() => events.length === 3)
    expect(events.map((e) => e.type)).toEqual(['message', 'typing', 'read'])
    expect(events[0].message.content).toBe('En direct')
    expect(statuses[0]).toBe('open')
    stop()
  })

  it("s'arrête proprement : plus de reconnexion après stop()", async () => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    sseWrites.length = 0
    const before = sseHits
    const stop = s.openChatStream('A1', undefined, () => null, () => {})
    await until(() => sseHits === before + 1)
    stop()
    await new Promise((r) => setTimeout(r, 300))
    expect(sseHits).toBe(before + 1)
  })

  it('signale une erreur quand le Core refuse le flux', async () => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    sseStatus = 403
    const statuses: string[] = []
    const stop = s.openChatStream('A1', 'p1', () => 'tok', () => {}, (st) => statuses.push(st))
    await until(() => statuses.includes('error'))
    stop()
    sseStatus = 200
  })
})

describe('chatService : endpoints tnt-chat-core hors module Go-Freelancer', () => {
  it('lit les détails des messages (réponse, épingle, fichiers, réactions)', async () => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    const meta = await s.getChatDetails('A1', 'p1')
    expect(calls.at(-1)?.url).toBe('/api/v1/chat/NEGOTIATION/A1/messages?with=p1')
    expect(meta.get('m1')).toMatchObject({ replyToId: 'm0', pinned: true, reactions: { '👍': 2 } })
    expect(meta.get('m1')?.attachments?.[0].fileName).toBe('a.pdf')
  })

  it('envoie une réponse avec fichier par tnt-chat-core et rend un message au format de négociation', async () => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    const m = await s.postRichChatMessage('A1', 'Voir', 'p1', { replyTo: 'm0', attachments: [{ fileRef: 'f1', fileName: 'a.pdf', mimeType: 'application/pdf', sizeBytes: 10 }] })
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/v1/chat/NEGOTIATION/A1/messages?with=p1', body: { content: 'Voir', replyTo: 'm0' } })
    expect(m).toMatchObject({ id: 'm5', announcementId: 'A1', replyToId: 'm0', sender: { userType: 'CLIENT' } })
    await expect(s.postRichChatMessage('A1', 'fermé', undefined, {})).rejects.toMatchObject({ response: { status: 409 } })
    expect(calls.at(-1)?.url).toBe('/api/v1/chat/NEGOTIATION/A1/messages')
  })

  it('modifie, supprime, réagit, épingle et signale un message', async () => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    await s.editChatMessage('m1', 'Corrigé')
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', url: '/api/v1/chat/messages/m1', body: { content: 'Corrigé' } })
    expect(await s.toggleChatReaction('m1', '👍')).toBe(true)
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: '/api/v1/chat/messages/m1/reaction', body: { emoji: '👍' } })
    await s.pinChatMessage('m1', true)
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: '/api/v1/chat/messages/m1/pin', body: { value: true } })
    await s.reportChatMessage('m1', 'insulte')
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/v1/chat/messages/m1/report', body: { reason: 'insulte' } })
    await expect(s.reportChatMessage('m1', 'deja')).rejects.toMatchObject({ response: { status: 409 } })
    await s.deleteChatMessage('m1')
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', url: '/api/v1/chat/messages/m1' })
  })

  it('règle silence, archivage et blocages, et lit pastille et boîte de réception', async () => {
    vi.resetModules()
    const s = await import('@/services/chatService')
    await s.setChatMuted('A1', true, 'p1')
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: '/api/v1/chat/NEGOTIATION/A1/mute?with=p1', body: { value: true } })
    await s.setChatArchived('A1', false)
    expect(calls.at(-1)?.url).toBe('/api/v1/chat/NEGOTIATION/A1/archive')
    expect(await s.listBlockedUsers()).toEqual(['u9'])
    await s.blockUser('u9'); expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: '/api/v1/chat/blocks/u9' })
    await s.unblockUser('u9'); expect(calls.at(-1)).toMatchObject({ method: 'DELETE', url: '/api/v1/chat/blocks/u9' })
    expect(await s.getChatUnreadTotal()).toBe(4)
    const inbox = await s.listChatInbox({ page: 0, size: 20 })
    expect(inbox.total).toBe(7)
    expect(inbox.items[0]).toMatchObject({ contextId: 'A1', lastMessageText: 'Salut', unread: 2 })
  })
})
