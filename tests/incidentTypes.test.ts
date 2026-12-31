import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn()
vi.mock('@/lib/axios', () => ({ default: { get: (...a: unknown[]) => get(...a) } }))
vi.mock('@/lib/i18n/global', () => ({ translate: (k: string) => k, lazyValue: <T,>(b: () => T) => b() }))

import { declarableIncidentTypes, incidentTypeLabel, INCIDENT_TYPE_OPTIONS } from '@/services/incidentService'

beforeEach(() => { get.mockReset() })

describe('incident types a courier can declare', () => {
  it('keeps only the types the Core lists as declarable by a courier', async () => {
    get.mockResolvedValue({ data: ['DRIVER_GPS_LOSS', 'VEHICLE_ENGINE_FAILURE', 'DRIVER_DECEASED_UNKNOWN'] })
    expect((await declarableIncidentTypes()).map((o) => o.value)).toEqual(['DRIVER_GPS_LOSS', 'VEHICLE_ENGINE_FAILURE'])
    expect(get).toHaveBeenCalledWith('/api/v1/incidents/declarable-types')
  })
  it('falls back to the whole list when the Core does not answer', async () => {
    get.mockImplementation(async () => { throw new Error('down') })
    expect(await declarableIncidentTypes()).toHaveLength(INCIDENT_TYPE_OPTIONS.length)
  })
  it('never offers a type the Core refuses to courier declarations (prefixes of the Core rule)', () => {
    const allowed = ['DRIVER_', 'VEHICLE_', 'CLIENT_', 'PARCEL_', 'GEO_', 'RELAY_', 'REGULATORY_', 'HUMAN_']
    for (const o of INCIDENT_TYPE_OPTIONS) expect(allowed.some((p) => o.value.startsWith(p)), o.value).toBe(true)
  })
  it('reads an unknown type as plain words', () => {
    expect(incidentTypeLabel('AGENCY_SYSTEM_DOWN')).toBe('Agency system down')
  })
})
