import { describe, expect, it } from 'vitest'
import { MAX_POINTS, MIN_GAP_MS, activeDeliveryId, addPoint, readTrail, writeTrail, type GpsPoint } from '@/lib/gpsTrail'
import { createMemoryStore, enqueueGps, enqueueStatus, toPushRequest } from '@/lib/offlineQueue'

const p = (i: number): GpsPoint => ({ lat: 3.8 + i * 1e-4, lng: 11.5, atMs: 1_000_000 + i * MIN_GAP_MS })

describe('trace GPS hors ligne', () => {
  it('ignore les positions trop rapprochées dans le temps ou invalides', () => {
    let t = addPoint([], p(0))
    t = addPoint(t, { ...p(0), atMs: p(0).atMs + 1000 })
    expect(t).toHaveLength(1)
    expect(addPoint(t, { lat: 120, lng: 0, atMs: p(5).atMs })).toHaveLength(1)
    expect(addPoint(t, { lat: NaN, lng: 0, atMs: p(5).atMs })).toHaveLength(1)
    expect(addPoint(t, p(1))).toHaveLength(2)
  })
  it('garde les 120 points les plus récents et oublie ce qui a plus de 24 h', () => {
    let t: GpsPoint[] = []
    for (let i = 0; i < MAX_POINTS + 30; i++) t = addPoint(t, p(i))
    expect(t).toHaveLength(MAX_POINTS)
    expect(t[t.length - 1]).toEqual(p(MAX_POINTS + 29))
    const old = addPoint([p(0)], { lat: 3.9, lng: 11.6, atMs: p(0).atMs + 25 * 3600 * 1000 })
    expect(old).toHaveLength(1)
    expect(old[0].lat).toBe(3.9)
  })
  it('choisit la livraison en cours de route', () => {
    expect(activeDeliveryId([{ delivery: { id: 'A', status: 'ASSIGNED' } }, { delivery: { id: 'B', status: 'IN_TRANSIT' } }])).toBe('B')
    expect(activeDeliveryId([{ delivery: { id: 'A', status: 'DELIVERED' } }])).toBeNull()
  })
  it('relit la trace écrite, et une valeur abîmée donne une trace vide', () => {
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) }
    writeTrail('u1', [p(0), p(1)], storage)
    expect(readTrail('u1', storage)).toEqual([p(0), p(1)])
    writeTrail('u1', [], storage)
    expect(readTrail('u1', storage)).toEqual([])
    mem.set('tnt.gpsTrail.u2', '{pas du json')
    expect(readTrail('u2', storage)).toEqual([])
  })
})

describe('opération GPS_UPDATE dans la file', () => {
  it('numérote après les autres opérations et part en chaîne JSON sans preuves', async () => {
    const store = createMemoryStore()
    await enqueueStatus(store, { deliveryId: 'D1', status: 'PICKED_UP', newId: () => 'op1' })
    const gps = await enqueueGps(store, { deliveryId: 'D1', points: [p(0), p(1)], newId: () => 'op2' })
    expect(gps).toMatchObject({ type: 'GPS_UPDATE', aggregateId: 'D1', sequenceNumber: 2 })
    const body = toPushRequest((await store.all()).sort((a, b) => a.sequenceNumber - b.sequenceNumber), new Map())
    const sent = JSON.parse(body.operations[1].payload)
    expect(body.operations[1].type).toBe('GPS_UPDATE')
    expect(sent.points).toHaveLength(2)
    expect(sent.proofs).toBeUndefined()
  })
  it('ne crée rien pour une trace vide', async () => {
    const store = createMemoryStore()
    expect(await enqueueGps(store, { deliveryId: 'D1', points: [] })).toBeNull()
    expect(await store.all()).toHaveLength(0)
  })
})
