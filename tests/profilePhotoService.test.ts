import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), delete: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { fetchMyPhotoBlob, fetchMyPhotoInfo, removeMyPhoto, uploadMyPhoto } from '@/services/profilePhotoService'

describe('profilePhotoService (Kernel photo relayed by the Core)', () => {
  beforeEach(() => { client.get.mockReset(); client.put.mockReset(); client.delete.mockReset() })

  it('uploads the picture as multipart field "file" with PUT /actors/me/photo', async () => {
    client.put.mockResolvedValue({ data: { data: { photoId: 'f1', contentType: 'image/png', size: 12, analysisStatus: 'CLEAN' } } })
    const info = await uploadMyPhoto(new File(['x'], 'me.png', { type: 'image/png' }))
    const [url, form] = client.put.mock.calls[0]
    expect(url).toBe('/api/v1/actors/me/photo')
    expect(form).toBeInstanceOf(FormData)
    expect((form as FormData).get('file')).toBeInstanceOf(File)
    expect(info).toEqual({ photoId: 'f1', contentType: 'image/png', size: 12, analysisStatus: 'CLEAN' })
  })

  it('reads no photo as null, not as an error', async () => {
    client.get.mockResolvedValue({ status: 404, data: null })
    expect(await fetchMyPhotoInfo()).toBeNull()
    expect(await fetchMyPhotoBlob()).toBeNull()
  })

  it('returns the image blob when there is a photo', async () => {
    const blob = new Blob(['img'], { type: 'image/png' })
    client.get.mockResolvedValue({ status: 200, data: blob })
    expect(await fetchMyPhotoBlob()).toBe(blob)
    expect(client.get.mock.calls[0][0]).toBe('/api/v1/actors/me/photo/content')
    expect(client.get.mock.calls[0][1].responseType).toBe('blob')
  })

  it('removes the photo with DELETE', async () => {
    client.delete.mockResolvedValue({ status: 204 })
    await removeMyPhoto()
    expect(client.delete).toHaveBeenCalledWith('/api/v1/actors/me/photo')
  })
})
