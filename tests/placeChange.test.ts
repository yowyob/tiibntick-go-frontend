import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

import {
  isPastDeadline,
  minutesLeft,
  normalizePlaceChange,
  normalizePlaceChanges,
  normalizeQuote,
  normalizeRecipientChanges,
  placeBody,
  placeErrorKey,
  placeErrorNeedsRefresh,
  placeProblem,
  readSnapshot,
} from '@/lib/placeChange'
import { emptyPlace } from '@/lib/send/model'
import fr from '@/locales/fr.json'
import en from '@/locales/en.json'

/* ───────────── Logique pure ───────────── */

const withCoords = () => ({ ...emptyPlace(), street: 'Rue 1.234', district: 'Bastos', latitude: 3.8667, longitude: 11.5167 })
const httpError = (status: number, data?: unknown) => ({ response: { status, data } })

describe('changement de lieu : corps de la demande', () => {
  it('une adresse part imbriquée avec ses coordonnées, jamais avec un point relais', () => {
    const body = placeBody({ type: 'address', place: withCoords() })
    expect(body).toEqual({
      newDeliveryAddress: { type: 'SECONDARY', address: { street: 'Rue 1.234', quarter: 'Bastos', city: 'Yaoundé', region: 'Centre', country: 'Cameroun', coordinates: { latitude: 3.8667, longitude: 11.5167 } } },
    })
    expect(body).not.toHaveProperty('newTargetRelayPointId')
    expect(body).not.toHaveProperty('acceptSupplement')
  })
  it('un point relais part seul ; acceptSupplement n’est posé que sur la demande', () => {
    expect(placeBody({ type: 'relay', relayId: 'rp-1' })).toEqual({ newTargetRelayPointId: 'rp-1' })
    expect(placeBody({ type: 'relay', relayId: 'rp-1' }, true)).toEqual({ newTargetRelayPointId: 'rp-1', acceptSupplement: true })
    expect(placeBody({ type: 'relay', relayId: 'rp-1' }, false)).toMatchObject({ acceptSupplement: false })
  })
  it('une adresse sans coordonnées n’est pas prête : le Core la refuserait (422)', () => {
    expect(placeProblem(null)).toBe('place_required')
    expect(placeProblem({ type: 'relay', relayId: '' })).toBe('place_required')
    expect(placeProblem({ type: 'relay', relayId: 'rp-1' })).toBeNull()
    expect(placeProblem({ type: 'address', place: { ...withCoords(), street: '' } })).toBe('street_required')
    expect(placeProblem({ type: 'address', place: { ...withCoords(), latitude: undefined } })).toBe('coordinates_required')
    expect(placeProblem({ type: 'address', place: { ...withCoords(), latitude: 0, longitude: 0 } })).toBe('coordinates_required')
    expect(placeProblem({ type: 'address', place: withCoords() })).toBeNull()
  })
})

describe('changement de lieu : lecture des réponses du Core', () => {
  it('devis après la collecte : kilomètres, état de la route, frais et phrase du Core', () => {
    expect(normalizeQuote({ kind: 'ADDRESS', phase: 'AFTER_PICKUP', place: 'Rue X, Douala', extraKm: 4.2, roadFactor: 1.3, feeAmount: 1200, feeCurrency: 'XAF', breakdown: '4,2 km en plus × 1,3', answerMinutes: 30, supplementRequired: true }))
      .toEqual({ kind: 'ADDRESS', phase: 'AFTER_PICKUP', place: 'Rue X, Douala', extraKm: 4.2, roadFactor: 1.3, feeAmount: 1200, feeCurrency: 'XAF', breakdown: '4,2 km en plus × 1,3', answerMinutes: 30, supplementRequired: true })
  })
  it('devis avant la collecte : gratuit, ni kilomètres ni route (jamais inventés)', () => {
    const q = normalizeQuote({ kind: 'RELAY_TARGET', phase: 'BEFORE_PICKUP', place: 'Chez Awa', extraKm: null, roadFactor: null, feeAmount: 0, feeCurrency: 'XAF', breakdown: 'Avant la collecte : gratuit', answerMinutes: 30, supplementRequired: false })
    expect(q).toMatchObject({ extraKm: null, roadFactor: null, feeAmount: 0, supplementRequired: false })
  })
  it('une demande : les cinq états, un état inconnu reste inconnu, une ligne sans identifiant est écartée', () => {
    for (const status of ['PENDING', 'ACCEPTED', 'REFUSED', 'EXPIRED', 'CANCELLED']) expect(normalizePlaceChange({ id: 'r', status })?.status).toBe(status)
    expect(normalizePlaceChange({ id: 'r', status: 'TELEPORTED' })?.status).toBeNull()
    expect(normalizePlaceChange({ status: 'PENDING' })).toBeNull()
    expect(normalizePlaceChanges({ not: 'a list' })).toEqual([])
    expect(normalizePlaceChange({ id: 'r', expiresAt: 'pas une date' })?.expiresAt).toBeNull()
  })
  it('délai restant : minutes entières vers le haut, 0 une fois passé ; une demande en retard n’est plus répondable', () => {
    const now = Date.parse('2026-12-25T10:00:00Z')
    expect(minutesLeft('2026-12-25T10:12:01Z', now)).toBe(13)
    expect(minutesLeft('2026-12-25T10:00:00Z', now)).toBe(0)
    expect(minutesLeft(null, now)).toBe(0)
    expect(isPastDeadline({ status: 'PENDING', expiresAt: '2026-12-25T09:59:00Z' }, now)).toBe(true)
    expect(isPastDeadline({ status: 'PENDING', expiresAt: '2026-12-25T10:30:00Z' }, now)).toBe(false)
    expect(isPastDeadline({ status: 'ACCEPTED', expiresAt: '2026-12-25T09:59:00Z' }, now)).toBe(false)
  })
  it('journal des changements de destinataire : le mode et le nom, jamais le reste du cliché', () => {
    const lines = normalizeRecipientChanges([
      { id: 'c1', changedAt: '2026-12-25T10:00:00Z', phase: 'AFTER_PICKUP', kind: 'CONTACT', feeAmount: 500, feeCurrency: 'XAF', feeStatus: 'DUE',
        beforeSnapshot: 'mode=ACCOUNT; account=u1; name=Awa M; email=a***@mail.cm; phone=+2376****56; revealAt=null; gift=false; language=fr',
        afterSnapshot: 'mode=EXTERNAL; account=null; name=Bob K; email=b***@mail.cm; phone=null; revealAt=null; gift=false; language=en' },
      { phase: 'AFTER_PICKUP' },
    ])
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ kind: 'CONTACT', phase: 'AFTER_PICKUP', feeAmount: 500, feeStatus: 'DUE' })
    expect(readSnapshot(lines[0].before)).toEqual({ mode: 'ACCOUNT', name: 'Awa M' })
    expect(readSnapshot(lines[0].after)).toEqual({ mode: 'EXTERNAL', name: 'Bob K' })
    expect(readSnapshot(null)).toEqual({ mode: null, name: null })
  })
})

describe('changement de lieu : erreurs du Core par code', () => {
  const codes: Array<[number, string, string]> = [
    [409, 'NO_COURIER_YET', 'placechange.err.no_courier'],
    [400, 'PLACE_REQUIRED', 'placechange.err.place_required'],
    [400, 'PLACE_AMBIGUOUS', 'placechange.err.place_ambiguous'],
    [422, 'PLACE_WITHOUT_COORDINATES', 'placechange.err.no_coordinates'],
    [503, 'ROUTE_UNAVAILABLE', 'placechange.err.route_unavailable'],
    [409, 'SUPPLEMENT_NOT_ACCEPTED', 'placechange.err.supplement_not_accepted'],
    [409, 'DESTINATION_CHANGE_PENDING', 'placechange.err.pending'],
    [404, 'DESTINATION_CHANGE_NOT_FOUND', 'placechange.err.not_found'],
    [409, 'DESTINATION_CHANGE_CLOSED', 'placechange.err.closed'],
    [409, 'PARCEL_CLOSED', 'placechange.err.parcel_closed'],
  ]
  it.each(codes)('%i %s → %s, traduit en fr et en', (status, code, key) => {
    expect(placeErrorKey(httpError(status, { code }))).toBe(key)
    expect((fr.go as Record<string, string>)[key]).toBeTruthy()
    expect((en.go as Record<string, string>)[key]).toBeTruthy()
  })
  it('un 503 sans code dit « itinéraire indisponible », jamais un montant deviné ; les autres statuts ont leur phrase', () => {
    expect(placeErrorKey(httpError(503, {}))).toBe('placechange.err.route_unavailable')
    expect(placeErrorKey(httpError(409, {}))).toBe('placechange.err.conflict')
    expect(placeErrorKey(httpError(403, {}))).toBe('placechange.err.forbidden')
    expect(placeErrorKey(httpError(500, {}))).toBe('placechange.err.server')
    expect(placeErrorKey({ code: 'ERR_NETWORK' })).toBe('placechange.err.offline')
    expect(placeErrorKey(new Error('boom'))).toBe('placechange.err.generic')
  })
  it('une demande déjà prise ou close demande de relire la liste', () => {
    expect(placeErrorNeedsRefresh(httpError(409, { code: 'DESTINATION_CHANGE_PENDING' }))).toBe(true)
    expect(placeErrorNeedsRefresh(httpError(409, { code: 'DESTINATION_CHANGE_CLOSED' }))).toBe(true)
    expect(placeErrorNeedsRefresh(httpError(503, { code: 'ROUTE_UNAVAILABLE' }))).toBe(false)
  })
})

/* ───────────── Services contre un faux Core (vrais appels HTTP) ───────────── */

let server: http.Server
let origin = ''
const calls: Array<{ method: string; url: string; body: any; headers: http.IncomingHttpHeaders }> = []

const REQUEST = { id: 'R1', deliveryNeedId: 'N1', deliveryId: 'D1', requestedBy: 'u-s', courierUserId: 'u-c', requestedAt: '2026-12-25T10:00:00Z', kind: 'ADDRESS', placeLabel: 'Rue X, Douala', phase: 'AFTER_PICKUP', extraKm: 4.2, roadFactor: 1.3, feeAmount: 1200, feeCurrency: 'XAF', breakdown: '4,2 km × 1,3', status: 'PENDING', expiresAt: '2026-12-25T10:30:00Z', decidedAt: null }
const QUOTE = { kind: 'ADDRESS', phase: 'AFTER_PICKUP', place: 'Rue X, Douala', extraKm: 4.2, roadFactor: 1.3, feeAmount: 1200, feeCurrency: 'XAF', breakdown: '4,2 km × 1,3', answerMinutes: 30, supplementRequired: true }

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const url = req.url ?? ''
      const body = raw ? JSON.parse(raw) : undefined
      calls.push({ method: req.method ?? '', url, body, headers: req.headers })
      const json = (code: number, b?: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(b === undefined ? '' : JSON.stringify(b)) }

      if (url === '/api/delivery-needs/N1/destination-change/quote' && req.method === 'POST') {
        if (body.newDeliveryAddress && !body.newDeliveryAddress.address.coordinates) return json(422, { status: 422, code: 'PLACE_WITHOUT_COORDINATES' })
        if (body.newDeliveryAddress?.address.city === 'Garoua') return json(503, { status: 503, code: 'ROUTE_UNAVAILABLE' })
        return json(200, QUOTE)
      }
      if (url === '/api/delivery-needs/N1/destination-change' && req.method === 'POST') {
        if (body.newDeliveryAddress?.address.city === 'Limbé') return json(409, { status: 409, code: 'DESTINATION_CHANGE_PENDING' })
        if (!body.acceptSupplement) return json(409, { status: 409, code: 'SUPPLEMENT_NOT_ACCEPTED' })
        return json(201, { requestId: 'R1', status: 'PENDING', expiresAt: '2026-12-25T10:30:00Z', quote: QUOTE })
      }
      if (url === '/api/delivery-needs/N1/destination-changes') return json(200, [REQUEST, { ...REQUEST, id: 'R0', status: 'EXPIRED' }])
      if (url === '/api/v1/destination-changes/R1/cancel') return json(200, { ...REQUEST, status: 'CANCELLED' })
      if (url === '/api/v1/destination-changes/pending') return json(200, [REQUEST])
      if (url === '/api/v1/destination-changes/R1/accept') return json(200, { ...REQUEST, status: 'ACCEPTED' })
      if (url === '/api/v1/destination-changes/R1/refuse') return json(200, { ...REQUEST, status: 'REFUSED' })
      if (url === '/api/v1/destination-changes/R9/accept') return json(409, { status: 409, code: 'DESTINATION_CHANGE_CLOSED' })
      if (url === '/api/v1/destination-changes/R8/accept') return json(403, { status: 403 })

      if (url.startsWith('/api/v1/parcel-recipients/search')) {
        const q = new URL(url, 'http://x').searchParams
        if (q.get('email') === 'awa@mail.cm') return json(200, { found: true, you: false, userId: 'u-awa', displayName: 'Awa M.' })
        if (q.get('email') === 'moi@mail.cm') return json(200, { found: true, you: true, userId: 'me', displayName: 'Moi' })
        if (q.get('email') === 'trop@mail.cm') return json(429, { status: 429 })
        return json(200, { found: false, you: false })
      }
      if (url === '/api/delivery-needs/N1/recipient-change/quote') return json(200, { phase: 'AFTER_PICKUP', feeAmount: 500, feeCurrency: 'XAF', supplementRequired: true })
      if (url === '/api/delivery-needs/N1/recipient' && req.method === 'PATCH') {
        if (!body.acceptSupplement) return json(409, { status: 409, code: 'SUPPLEMENT_NOT_ACCEPTED' })
        if (body.recipientMode === 'ACCOUNT' && !body.recipientUserId) return json(400, { status: 400, code: 'RECIPIENT_ACCOUNT_REQUIRED' })
        return json(200, { changeId: 'C1', phase: 'AFTER_PICKUP', feeAmount: 500, feeCurrency: 'XAF', feeStatus: 'DUE', recipientMode: body.recipientMode })
      }
      if (url === '/api/delivery-needs/N1/recipient-changes') return json(200, [{ id: 'C1', changedAt: '2026-12-25T10:00:00Z', phase: 'AFTER_PICKUP', kind: 'CONTACT', feeAmount: 500, feeCurrency: 'XAF', feeStatus: 'DUE', beforeSnapshot: 'mode=SELF; name=', afterSnapshot: 'mode=EXTERNAL; name=Bob K' }])
      if (url === '/api/v1/parcel-codes/N1/resend-delivery' && req.method === 'POST') return json(202)
      json(404, { status: 404 })
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.TNT_CORE_URL = origin
})

afterAll(() => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()) }))

describe('services du changement de lieu (faux Core)', () => {
  it('devis : POST sans écriture, corps adresse avec coordonnées, jamais mis en cache', async () => {
    vi.resetModules()
    const s = await import('@/services/placeChangeService')
    const q = await s.quotePlaceChange('N1', { type: 'address', place: withCoords() })
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/delivery-needs/N1/destination-change/quote' })
    expect(calls.at(-1)?.body.newDeliveryAddress.address.coordinates).toEqual({ latitude: 3.8667, longitude: 11.5167 })
    expect(calls.at(-1)?.body).not.toHaveProperty('acceptSupplement')
    expect(calls.at(-1)?.headers['cache-control']).toBe('no-store')
    expect(q).toMatchObject({ extraKm: 4.2, roadFactor: 1.3, feeAmount: 1200, supplementRequired: true, answerMinutes: 30 })
  })

  it('devis : 422 sans coordonnées et 503 ROUTE_UNAVAILABLE remontent avec leur code, sans rejeu', async () => {
    vi.resetModules()
    const s = await import('@/services/placeChangeService')
    const before = calls.length
    await expect(s.quotePlaceChange('N1', { type: 'address', place: { ...withCoords(), latitude: undefined } })).rejects.toMatchObject({ response: { status: 422, data: { code: 'PLACE_WITHOUT_COORDINATES' } } })
    await expect(s.quotePlaceChange('N1', { type: 'address', place: { ...withCoords(), city: 'Garoua' } })).rejects.toMatchObject({ response: { status: 503, data: { code: 'ROUTE_UNAVAILABLE' } } })
    expect(calls.length - before).toBe(2)
  })

  it('demande : acceptSupplement part avec le corps ; sans lui le Core répond 409, et 409 DESTINATION_CHANGE_PENDING si une demande est déjà ouverte', async () => {
    vi.resetModules()
    const s = await import('@/services/placeChangeService')
    const sent = await s.requestPlaceChange('N1', { type: 'address', place: withCoords() }, true)
    expect(calls.at(-1)?.body.acceptSupplement).toBe(true)
    expect(sent).toMatchObject({ requestId: 'R1', status: 'PENDING', expiresAt: '2026-12-25T10:30:00Z' })
    expect(sent.quote.feeAmount).toBe(1200)
    await expect(s.requestPlaceChange('N1', { type: 'address', place: withCoords() }, false)).rejects.toMatchObject({ response: { status: 409, data: { code: 'SUPPLEMENT_NOT_ACCEPTED' } } })
    await expect(s.requestPlaceChange('N1', { type: 'address', place: { ...withCoords(), city: 'Limbé' } }, true)).rejects.toMatchObject({ response: { status: 409, data: { code: 'DESTINATION_CHANGE_PENDING' } } })
  })

  it('point relais : le corps ne porte que l’identifiant du relais', async () => {
    vi.resetModules()
    const s = await import('@/services/placeChangeService')
    await s.requestPlaceChange('N1', { type: 'relay', relayId: 'rp-1' }, true)
    expect(calls.at(-1)?.body).toEqual({ newTargetRelayPointId: 'rp-1', acceptSupplement: true })
  })

  it('historique, annulation, boîte du livreur, réponses', async () => {
    vi.resetModules()
    const s = await import('@/services/placeChangeService')
    const history = await s.listPlaceChanges('N1')
    expect(history.map((h) => h.status)).toEqual(['PENDING', 'EXPIRED'])
    expect((await s.cancelPlaceChange('R1'))?.status).toBe('CANCELLED')
    expect((await s.listPendingPlaceChanges()).map((p) => p.id)).toEqual(['R1'])
    expect(calls.at(-1)?.headers['cache-control']).toBe('no-store')
    expect((await s.respondPlaceChange('R1', true))?.status).toBe('ACCEPTED')
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/v1/destination-changes/R1/accept' })
    expect((await s.respondPlaceChange('R1', false))?.status).toBe('REFUSED')
    expect(calls.at(-1)?.url).toBe('/api/v1/destination-changes/R1/refuse')
    await expect(s.respondPlaceChange('R9', true)).rejects.toMatchObject({ response: { status: 409, data: { code: 'DESTINATION_CHANGE_CLOSED' } } })
    await expect(s.respondPlaceChange('R8', true)).rejects.toMatchObject({ response: { status: 403 } })
  })
})

describe('services du destinataire (faux Core)', () => {
  it('recherche de compte : e-mail exact en paramètre, résultat sans contact ; soi-même ; personne ; 429', async () => {
    vi.resetModules()
    const s = await import('@/services/recipientService')
    expect(await s.searchRecipientAccount({ email: 'awa@mail.cm' })).toEqual({ found: true, you: false, account: { userId: 'u-awa', displayName: 'Awa M.' } })
    expect(calls.at(-1)).toMatchObject({ method: 'GET', url: '/api/v1/parcel-recipients/search?email=awa%40mail.cm' })
    expect(calls.at(-1)?.headers['cache-control']).toBe('no-store')
    expect(await s.searchRecipientAccount({ email: 'moi@mail.cm' })).toEqual({ found: true, you: true })
    expect(await s.searchRecipientAccount({ phone: '+237677123456' })).toEqual({ found: false })
    expect(calls.at(-1)?.url).toBe('/api/v1/parcel-recipients/search?phone=%2B237677123456')
    await expect(s.searchRecipientAccount({ email: 'trop@mail.cm' })).rejects.toMatchObject({ response: { status: 429 } })
  })

  it('changement de destinataire : devis, PATCH avec acceptSupplement, journal, renvoi du code', async () => {
    vi.resetModules()
    const s = await import('@/services/recipientService')
    expect(await s.getRecipientChangeQuote('N1')).toEqual({ phase: 'AFTER_PICKUP', feeAmount: 500, feeCurrency: 'XAF', supplementRequired: true })
    await expect(s.changeRecipient('N1', { recipientMode: 'SELF', acceptSupplement: false })).rejects.toMatchObject({ response: { status: 409, data: { code: 'SUPPLEMENT_NOT_ACCEPTED' } } })
    await expect(s.changeRecipient('N1', { recipientMode: 'ACCOUNT', acceptSupplement: true })).rejects.toMatchObject({ response: { status: 400, data: { code: 'RECIPIENT_ACCOUNT_REQUIRED' } } })
    const out = await s.changeRecipient('N1', { recipientMode: 'EXTERNAL', recipientEmail: 'bob@mail.cm', acceptSupplement: true })
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', url: '/api/delivery-needs/N1/recipient' })
    expect(out).toEqual({ changeId: 'C1', phase: 'AFTER_PICKUP', feeAmount: 500, feeCurrency: 'XAF', feeStatus: 'DUE', recipientMode: 'EXTERNAL' })
    const journal = await s.listRecipientChanges('N1')
    expect(journal).toHaveLength(1)
    await s.resendDeliveryCode('N1')
    expect(calls.at(-1)).toMatchObject({ method: 'POST', url: '/api/v1/parcel-codes/N1/resend-delivery' })
  })
})
