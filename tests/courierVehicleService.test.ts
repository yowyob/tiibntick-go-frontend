import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import {
  addVehiclePhoto,
  getMyAvailability,
  getMyVehicle,
  needsCapacity,
  normalizeVehicle,
  saveMyVehicle,
  setMyAvailability,
  validateVehicle,
} from '@/services/courierVehicleService'

describe('courierVehicleService (véhicule et disponibilité du livreur)', () => {
  beforeEach(() => { client.get.mockReset(); client.put.mockReset(); client.post.mockReset() })

  it('exige la capacité maximale, comme le Core (400 sinon)', () => {
    expect(validateVehicle({ vehicleType: 'moto', plateNumber: 'LT 123 AB' })).toEqual(['maxCapacityKg'])
    expect(validateVehicle({ vehicleType: 'moto', plateNumber: 'LT 123 AB', maxCapacityKg: 0 })).toEqual(['maxCapacityKg'])
    expect(validateVehicle({ vehicleType: 'moto', plateNumber: 'LT 123 AB', maxCapacityKg: 40 })).toEqual([])
  })

  it('refuse une plaque hors format et un coffre incomplet', () => {
    expect(validateVehicle({ vehicleType: 'moto', plateNumber: '!', maxCapacityKg: 10 })).toContain('plateNumber')
    expect(validateVehicle({ vehicleType: 'moto', plateNumber: 'AB 12', maxCapacityKg: 10, trunk: { length: 30, width: 20 } })).toContain('trunk')
    expect(validateVehicle({ vehicleType: 'moto', plateNumber: 'AB 12', maxCapacityKg: 10, trunk: { length: 30, width: 20, height: 10 } })).toEqual([])
  })

  it('un véhicule sans capacité connue est à compléter', () => {
    expect(needsCapacity(null)).toBe(true)
    expect(needsCapacity(normalizeVehicle({ plateNumber: 'AB 12', maxCapacityKg: null }))).toBe(true)
    expect(needsCapacity(normalizeVehicle({ plateNumber: 'AB 12', maxCapacityKg: 25 }))).toBe(false)
  })

  it('envoie maxCapacityKg, la plaque normalisée et le coffre avec son unité', async () => {
    client.put.mockResolvedValue({ data: { vehicleType: 'MOTORBIKE', category: 'moto', plateNumber: 'LT 123 AB', maxCapacityKg: 40, photoUrls: [] } })
    const v = await saveMyVehicle({ vehicleType: 'moto', plateNumber: ' lt 123 ab ', maxCapacityKg: 40, trunk: { length: 30, width: 20, height: 10 } })
    expect(client.put).toHaveBeenCalledWith('/api/v1/gofp/freelancer-profiles/me/vehicle', {
      vehicleType: 'moto', plateNumber: 'LT 123 AB', maxCapacityKg: 40,
      trunkLength: 30, trunkWidth: 20, trunkHeight: 10, trunkDimensionUnit: 'cm',
    })
    expect(v.maxCapacityKg).toBe(40)
  })

  it("n'envoie pas de coffre quand il n'est pas saisi (le coffre existant reste inchangé)", async () => {
    client.put.mockResolvedValue({ data: {} })
    await saveMyVehicle({ vehicleType: 'moto', plateNumber: 'AB 12', maxCapacityKg: 10 })
    expect(Object.keys(client.put.mock.calls[0][1])).toEqual(['vehicleType', 'plateNumber', 'maxCapacityKg'])
  })

  it("lit 'pas de véhicule' (404) comme null", async () => {
    client.get.mockRejectedValue({ response: { status: 404 } })
    expect(await getMyVehicle()).toBeNull()
    client.get.mockRejectedValue({ response: { status: 500 } })
    await expect(getMyVehicle()).rejects.toBeTruthy()
  })

  it('envoie la photo en multipart (champ file) et peut remplacer les anciennes', async () => {
    client.post.mockResolvedValue({ data: { plateNumber: 'AB 12', photoUrls: ['/uploads/images/vehicule_a.jpg', 'https://cdn.example/b.png'] } })
    const v = await addVehiclePhoto(new File(['x'], 'v.png', { type: 'image/png' }), true)
    const [url, form, cfg] = client.post.mock.calls[0]
    expect(url).toBe('/api/v1/gofp/freelancer-profiles/me/vehicle/photos')
    expect((form as FormData).get('file')).toBeInstanceOf(File)
    expect(cfg).toEqual({ params: { reset: true } })
    expect(v.photoUrls).toEqual(['/api/core-gateway/uploads/images/vehicule_a.jpg', 'https://cdn.example/b.png'])
  })

  it('lit et change la disponibilité', async () => {
    client.get.mockResolvedValue({ data: { status: 'PAUSED' } })
    expect(await getMyAvailability()).toBe('PAUSED')
    client.put.mockResolvedValue({ data: { status: 'AVAILABLE' } })
    expect(await setMyAvailability('AVAILABLE')).toBe('AVAILABLE')
    expect(client.put).toHaveBeenCalledWith('/api/v1/gofp/freelancer-profiles/me/availability', { status: 'AVAILABLE' })
  })
})
