import apiClient from '@/lib/axios'

/**
 * Photo de profil du compte. Tout est géré par le Kernel (stockage, analyse, lien avec le compte) : le Core
 * ne fait que relayer ses endpoints, et ce service ne contient aucune règle de son cru.
 *
 *   PUT    /api/v1/actors/me/photo          (multipart, champ « file »)
 *   GET    /api/v1/actors/me/photo          métadonnées — 404 si aucune photo
 *   DELETE /api/v1/actors/me/photo
 *   GET    /api/v1/actors/me/photo/content  l'image (relue avec le jeton, d'où un blob)
 *   GET    /api/v1/actors/{actorId}/photo/content  l'image d'un autre acteur
 */
const BASE = '/api/v1/actors'

export interface ProfilePhotoInfo {
  photoId: string
  contentType?: string
  size?: number
  analysisStatus?: string
}

const toInfo = (d: any): ProfilePhotoInfo => ({
  photoId: String(d?.photoId ?? ''),
  contentType: d?.contentType ?? undefined,
  size: typeof d?.size === 'number' ? d.size : undefined,
  analysisStatus: d?.analysisStatus ?? undefined,
})

export async function fetchMyPhotoInfo(): Promise<ProfilePhotoInfo | null> {
  const res = await apiClient.get(`${BASE}/me/photo`, { validateStatus: (s) => s === 200 || s === 404 })
  return res.status === 200 ? toInfo(res.data?.data ?? res.data) : null
}

/** L'image de ma photo, ou `null` si je n'en ai pas. */
export async function fetchMyPhotoBlob(): Promise<Blob | null> {
  const res = await apiClient.get(`${BASE}/me/photo/content`, {
    responseType: 'blob',
    validateStatus: (s) => s === 200 || s === 404,
  })
  return res.status === 200 ? (res.data as Blob) : null
}

/** L'image de la photo d'un autre acteur (livreur vu par un client…), ou `null`. */
export async function fetchActorPhotoBlob(actorId: string): Promise<Blob | null> {
  const res = await apiClient.get(`${BASE}/${encodeURIComponent(actorId)}/photo/content`, {
    responseType: 'blob',
    validateStatus: (s) => s === 200 || s === 404,
  })
  return res.status === 200 ? (res.data as Blob) : null
}

export async function uploadMyPhoto(file: File): Promise<ProfilePhotoInfo> {
  const form = new FormData()
  form.append('file', file, file.name)
  const res = await apiClient.put(`${BASE}/me/photo`, form)
  return toInfo(res.data?.data ?? res.data)
}

export async function removeMyPhoto(): Promise<void> {
  await apiClient.delete(`${BASE}/me/photo`)
}
