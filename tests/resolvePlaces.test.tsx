// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { addressQuery, coordsOf, useAnnouncementPoints } from '@/lib/resolvePlaces'

afterEach(cleanup)
// a block body: returning the mock would make vitest call it again as a cleanup function
beforeEach(() => { client.get.mockReset() })

const withCoords = (id: string) => ({ id, pickupAddress: { city: 'Yaoundé', latitude: 3.87, longitude: 11.52 }, deliveryAddress: { city: 'Douala', latitude: 4.05, longitude: 9.7 } })
// a distinct address per test: found positions are kept in a cache shared by the module
const typedOnly = (id: string) => ({ id, pickupAddress: { street: `Rue ${id}`, district: 'Bonanjo', city: 'Douala', country: 'CM' }, deliveryAddress: { description: `Marché ${id}`, city: 'Yaoundé' } })

describe('position d\'une annonce sans coordonnées enregistrées', () => {
  it('lit les coordonnées de l\'adresse et ignore 0/0 et les valeurs absentes', () => {
    expect(coordsOf({ latitude: 3.8, longitude: 11.5 })).toEqual({ lat: 3.8, lon: 11.5 })
    expect(coordsOf({ latitude: 0, longitude: 0 })).toBeNull()
    expect(coordsOf({ latitude: undefined, longitude: 11.5 })).toBeNull()
    expect(coordsOf(null)).toBeNull()
  })

  it('compose le texte à géocoder, et rien si la ville manque', () => {
    expect(addressQuery({ street: 'Rue Joss', district: 'Bonanjo', city: 'Douala', country: 'CM' })).toBe('Rue Joss, Bonanjo, Douala, CM')
    expect(addressQuery({ description: 'Marché Mokolo', city: 'Yaoundé' })).toBe('Marché Mokolo, Yaoundé')
    expect(addressQuery({ street: 'Rue Joss' })).toBe('')
  })

  it('coordonnées enregistrées : aucun appel au géocodage, position exacte', () => {
    const { result } = renderHook(() => useAnnouncementPoints(withCoords('a1')))
    expect(result.current).toMatchObject({ pickup: { lat: 3.87, lon: 11.52 }, delivery: { lat: 4.05, lon: 9.7 }, approximate: false, resolving: false })
    expect(client.get).not.toHaveBeenCalled()
  })

  it('adresses tapées sans coordonnées : position retrouvée par le Core, signalée comme approximative', async () => {
    client.get.mockImplementation((_url: string, cfg: { params: { query: string } }) =>
      Promise.resolve({ data: [{ address: cfg.params.query, lat: cfg.params.query.includes('Douala') ? 4.05 : 3.87, lon: cfg.params.query.includes('Douala') ? 9.7 : 11.52 }] }))
    const { result } = renderHook(() => useAnnouncementPoints(typedOnly('a2')))
    expect(result.current.resolving).toBe(true)
    await waitFor(() => expect(result.current.resolving).toBe(false))
    expect(result.current).toMatchObject({ pickup: { lat: 4.05, lon: 9.7 }, delivery: { lat: 3.87, lon: 11.52 }, approximate: true })
  })

  it('géocodage en échec ou sans résultat : pas de carte, sans erreur ni boucle', async () => {
    client.get.mockRejectedValue(new Error('boom'))
    const { result } = renderHook(() => useAnnouncementPoints(typedOnly('a3')))
    await waitFor(() => expect(result.current.resolving).toBe(false))
    expect(result.current).toMatchObject({ pickup: null, delivery: null, approximate: false })
    expect(client.get).toHaveBeenCalledTimes(2)
  })

  it('fenêtre fermée : aucun appel', () => {
    renderHook(() => useAnnouncementPoints(typedOnly('a4'), false))
    expect(client.get).not.toHaveBeenCalled()
  })
})
