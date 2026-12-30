import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { getAnnouncementByClientId } from '@/services/announcementService'

describe('annonces du client connecté', () => {
  beforeEach(() => client.get.mockReset())

  it("lit /mine : l'identité vient du jeton, jamais de l'identifiant du profil client (le Core refuse /client/{profil} en 403)", async () => {
    client.get.mockResolvedValue({ data: [] })
    await getAnnouncementByClientId('d1d3240c-c04d-4c45-b648-36304ca61db8')
    expect(client.get).toHaveBeenCalledTimes(1)
    expect(client.get.mock.calls[0][0]).toBe('/api/announcements/mine')
  })

  it("n'appelle rien tant que le profil client n'est pas connu", async () => {
    expect(await getAnnouncementByClientId('')).toEqual([])
    expect(client.get).not.toHaveBeenCalled()
  })
})
