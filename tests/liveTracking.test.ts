import { describe, expect, it } from 'vitest'
import { applyLiveTrackingEvent, parseLiveTrackingEvent } from '@/lib/liveTracking'
import type { TrackingResponseDTO } from '@/services/deliveryService'

const base = (status: TrackingResponseDTO['status']): TrackingResponseDTO => ({
  id: 'd1',
  status,
  createdAt: '2026-11-11T10:00:00Z',
  colis: { designation: 'Colis' },
  livreur: { id: 'l1', prenom: 'A', nom: 'B', telephone: '' },
  from: { label: 'A' },
  to: { label: 'B' },
})

describe('parseLiveTrackingEvent', () => {
  it('reads a mission status change', () => {
    expect(parseLiveTrackingEvent('{"missionId":"m","newStatus":"in_transit","previousStatus":"PICKED_UP"}'))
      .toEqual({ status: 'IN_TRANSIT' })
  })

  it('reads a live ETA with position, remaining time and distance', () => {
    const ev = parseLiveTrackingEvent(JSON.stringify({
      missionId: 'm',
      currentCoordinates: { latitude: 3.87, longitude: 11.52 },
      etaInterval: { lowerBound: '2026-11-11T10:20:00', upperBound: '2026-11-11T10:40:00', confidenceLevel: 0.8 },
      remainingDistanceKm: 4.25,
      remainingTimeMin: 22,
    }))
    expect(ev?.position).toEqual({ lat: 3.87, lng: 11.52 })
    expect(ev?.remainingMinutes).toBe(22)
    expect(ev?.remainingKm).toBe(4.25)
    expect(ev?.estimatedArrival).toMatch(/^\d{2}:\d{2}$/)
  })

  it('falls back to a relative time when the interval is unusable', () => {
    expect(parseLiveTrackingEvent('{"remainingTimeMin":7.4}')?.estimatedArrival).toBe('~7 min')
  })

  it('ignores garbage, unknown statuses and heartbeats', () => {
    expect(parseLiveTrackingEvent('not json')).toBeNull()
    expect(parseLiveTrackingEvent('null')).toBeNull()
    expect(parseLiveTrackingEvent('{"newStatus":"WHATEVER"}')).toBeNull()
    expect(parseLiveTrackingEvent('{}')).toBeNull()
  })
})

describe('applyLiveTrackingEvent', () => {
  it('moves the status, ETA, distance and livreur position', () => {
    const next = applyLiveTrackingEvent(base('PICKED_UP'), {
      status: 'IN_TRANSIT', estimatedArrival: '10:40', remainingKm: 4.25, position: { lat: 3.87, lng: 11.52 },
    })
    expect(next.status).toBe('IN_TRANSIT')
    expect(next.estimatedArrival).toBe('10:40')
    expect(next.distance).toBe('4.3 km')
    expect([next.freelancerLatitude, next.freelancerLongitude]).toEqual([3.87, 11.52])
  })

  it('never leaves a final state because of a late event', () => {
    for (const final of ['DELIVERED', 'CANCELLED', 'FAILED'] as const) {
      expect(applyLiveTrackingEvent(base(final), { status: 'IN_TRANSIT' }).status).toBe(final)
    }
  })

  it('shows an incident pause and its recovery', () => {
    const paused = applyLiveTrackingEvent(base('IN_TRANSIT'), { status: 'PAUSED_BY_INCIDENT' })
    expect(paused.status).toBe('PAUSED_BY_INCIDENT')
    expect(applyLiveTrackingEvent(paused, { status: 'IN_TRANSIT' }).status).toBe('IN_TRANSIT')
  })

  it('does not mutate its input', () => {
    const input = base('PICKED_UP')
    applyLiveTrackingEvent(input, { status: 'IN_TRANSIT' })
    expect(input.status).toBe('PICKED_UP')
  })
})

describe('états du colis publiés par le flux de suivi par code (D-137)', () => {
  it('lit les états de retour, litige et perte', async () => {
    const { parseLiveTrackingEvent } = await import('@/lib/liveTracking')
    for (const s of ['DELIVERY_FAILED', 'UNDER_DISPUTE', 'RETURN_REQUESTED', 'RETURN_IN_TRANSIT', 'RETURNED', 'LOST', 'DAMAGED']) {
      expect(parseLiveTrackingEvent(JSON.stringify({ trackingCode: 'T', previousStatus: 'IN_TRANSIT', newStatus: s }))?.status).toBe(s)
    }
  })

  it('un colis retourné ou perdu ne reprend plus d\'état, une remise ratée oui', async () => {
    const { applyLiveTrackingEvent } = await import('@/lib/liveTracking')
    const base: any = { id: 'x', status: 'RETURNED' }
    expect(applyLiveTrackingEvent(base, { status: 'IN_TRANSIT' }).status).toBe('RETURNED')
    expect(applyLiveTrackingEvent({ ...base, status: 'LOST' }, { status: 'IN_TRANSIT' }).status).toBe('LOST')
    expect(applyLiveTrackingEvent({ ...base, status: 'DELIVERY_FAILED' }, { status: 'OUT_FOR_DELIVERY' }).status).toBe('OUT_FOR_DELIVERY')
  })
})
