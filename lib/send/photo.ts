import { fitWithin } from '@/lib/imageProof'

/** Taille de la photo du colis envoyée avec l'annonce : assez pour reconnaître le colis, assez petite pour le réseau mobile. */
export const PARCEL_PHOTO_SIDE = 1024
export const PARCEL_PHOTO_QUALITY = 0.8
export const MAX_PHOTO_INPUT_BYTES = 15 * 1024 * 1024

export class PhotoError extends Error {
  constructor(public code: 'not_image' | 'too_big' | 'unreadable') {
    super(code)
  }
}

/** Réduit une image choisie par l'utilisateur et la renvoie en data URL JPEG. */
export async function compressPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new PhotoError('not_image')
  if (file.size > MAX_PHOTO_INPUT_BYTES) throw new PhotoError('too_big')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new PhotoError('unreadable'))
      el.src = url
    })
    const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight, PARCEL_PHOTO_SIDE)
    if (!width || !height) throw new PhotoError('unreadable')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new PhotoError('unreadable')
    ctx.drawImage(img, 0, 0, width, height)
    return canvas.toDataURL('image/jpeg', PARCEL_PHOTO_QUALITY)
  } finally {
    URL.revokeObjectURL(url)
  }
}
