import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { acceptInvitation, declineInvitation, inviteCourier, isOpen, listMyInvitations } from '@/services/needInvitationService'

describe('needInvitationService', () => {
  beforeEach(() => { client.get.mockReset(); client.post.mockReset() })

  it('liste mes invitations, dont le besoin joint ; ouverte = en attente et non expirée', async () => {
    client.get.mockResolvedValue({ data: [
      { id: 'I1', deliveryNeedId: 'N1', status: 'pending', remainingSeconds: 420, estimatedPrice: 2500, need: { id: 'N1', title: 'Colis', status: 'PENDING' } },
      { id: 'I2', deliveryNeedId: 'N2', status: 'PENDING', remainingSeconds: 0 },
      { id: 'I3', deliveryNeedId: 'N3', status: 'DECLINED', remainingSeconds: 100 },
    ] })
    const list = await listMyInvitations()
    expect(client.get).toHaveBeenCalledWith('/api/v1/gofp/invitations/mine')
    expect(list.map(isOpen)).toEqual([true, false, false])
    expect(list[0]).toMatchObject({ estimatedPrice: 2500, need: { id: 'N1', title: 'Colis' } })
  })

  it('accepte, refuse avec ou sans motif, invite', async () => {
    client.post.mockResolvedValueOnce({ data: { id: 'N1', status: 'ASSIGNED', deliveryId: 'D1' } })
    expect(await acceptInvitation('I1')).toMatchObject({ id: 'N1', deliveryId: 'D1' })
    expect(client.post).toHaveBeenLastCalledWith('/api/v1/gofp/invitations/I1/accept')
    client.post.mockResolvedValue({ data: { id: 'I1', status: 'DECLINED', declineReason: 'Trop loin' } })
    await declineInvitation('I1', '  Trop loin ')
    expect(client.post).toHaveBeenLastCalledWith('/api/v1/gofp/invitations/I1/decline', { reason: 'Trop loin' })
    await declineInvitation('I1')
    expect(client.post).toHaveBeenLastCalledWith('/api/v1/gofp/invitations/I1/decline', {})
    await inviteCourier('N1', 'F1')
    expect(client.post).toHaveBeenLastCalledWith('/api/delivery-needs/N1/invite', { freelancerId: 'F1' })
  })
})
