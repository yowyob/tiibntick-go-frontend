import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { acceptTerms, getMyAccount, sendSupportMessage, submitIdentityDocument } from '@/services/accountService'

describe('accountService', () => {
  beforeEach(() => { client.get.mockReset(); client.post.mockReset() })

  it('lit mon statut', async () => {
    client.get.mockResolvedValue({ data: { data: { userId: 'u1', status: 'RESTRICTED', identityStatus: 'VERIFIED', identityVerified: true } } })
    const a = await getMyAccount()
    expect(client.get).toHaveBeenCalledWith('/api/v1/users/me')
    expect(a).toMatchObject({ status: 'RESTRICTED', identityVerified: true })
  })

  it('accepte la version des conditions exigée, et refuse une version vide, trop longue ou avec espace', async () => {
    client.post.mockResolvedValue({})
    await acceptTerms(' 2027-01 ')
    expect(client.post).toHaveBeenCalledWith('/api/v1/users/me/terms', { version: '2027-01' })
    client.post.mockClear()
    for (const bad of ['', 'v 2', 'x'.repeat(17)]) await expect(acceptTerms(bad)).rejects.toThrow()
    expect(client.post).not.toHaveBeenCalled()
  })

  it('envoie un message au support, espaces retirés', async () => {
    client.post.mockResolvedValue({})
    await sendSupportMessage('  Je conteste.  ')
    expect(client.post).toHaveBeenCalledWith('/api/v1/users/me/support-message', { body: 'Je conteste.' })
  })

  it('dépose la pièce en privé puis la soumet avec sa référence', async () => {
    client.post.mockResolvedValueOnce({ data: { fileId: 'F1' } }).mockResolvedValueOnce({})
    const file = new File(['x'], 'cni.png', { type: 'image/png' })

    await submitIdentityDocument(file, 'NATIONAL_ID', 'FREELANCER')

    const [url1, form, opts1] = client.post.mock.calls[0]
    expect(url1).toBe('/api/v1/media/evidence')
    expect(form).toBeInstanceOf(FormData)
    expect(opts1).toEqual({ params: { documentType: 'NATIONAL_ID', public: false } })
    expect(client.post).toHaveBeenLastCalledWith('/api/v1/kyc/submit', { documentUrl: 'evidence:F1', documentType: 'NATIONAL_ID' }, { params: { actorType: 'FREELANCER' } })
  })

  it('si le dépôt ne renvoie pas d’identifiant, rien n’est soumis', async () => {
    client.post.mockResolvedValueOnce({ data: {} })
    await expect(submitIdentityDocument(new File(['x'], 'a.png'), 'PASSPORT')).rejects.toThrow()
    expect(client.post).toHaveBeenCalledTimes(1)
  })
})
