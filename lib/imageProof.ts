import { translate } from '@/lib/i18n/global'
/** Dimensions d'une photo réduite pour tenir dans la mémoire locale et le réseau mobile (ratio conservé). */
export const MAX_PROOF_SIDE = 1600
export const PROOF_JPEG_QUALITY = 0.82
export const MAX_PROOFS_PER_KIND = 3

export function fitWithin(width: number, height: number, max = MAX_PROOF_SIDE): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 }
  const longest = Math.max(width, height)
  if (longest <= max) return { width: Math.round(width), height: Math.round(height) }
  const ratio = max / longest
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) }
}

/** Preuves proposées selon l'étape visée : la photo au retrait, photo + signature à la remise. */
export function proofSlotsFor(status: string): Array<{ kind: 'PICKUP_PHOTO' | 'DELIVERY_PHOTO' | 'SIGNATURE'; label: string; required: boolean }> {
  switch (status) {
    case 'PICKED_UP':
      return [{ kind: 'PICKUP_PHOTO', label: translate('lib.imageproof.photo_du_colis_au_retrait'), required: false }]
    case 'DELIVERED':
    case 'AT_RELAY_HUB':
    case 'AT_RELAY_POINT':
      return [
        { kind: 'DELIVERY_PHOTO', label: translate('lib.imageproof.photo_du_colis_remis'), required: false },
        { kind: 'SIGNATURE', label: translate('lib.imageproof.signature_du_destinataire'), required: false },
      ]
    default:
      return []
  }
}

/** Taille lisible d'un fichier de preuve. */
export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`
}
