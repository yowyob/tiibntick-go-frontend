import apiClient from '@/lib/axios'
import { toMyAccount, type MyAccount } from '@/lib/account'

/**
 * Statut de la personne et identité vérifiée (Core).
 *   GET  /api/v1/users/me                      statut, motif, fin de suspension, identité
 *   POST /api/v1/users/me/terms               accepte la version des conditions d'utilisation que le Core exige (D-377)
 *   POST /api/v1/users/me/support-message      écrire au support, jamais bloqué même banni (5 messages / heure)
 *   POST /api/v1/media/evidence                dépose la pièce d'identité (privée) → fileId
 *   POST /api/v1/kyc/submit?actorType=…        soumet la pièce ; la personne passe « en revue »
 */
export async function getMyAccount(): Promise<MyAccount> {
  const res = await apiClient.get('/api/v1/users/me')
  return toMyAccount(res.data)
}

/** Accepte une version des conditions (16 caractères au plus, sans espace) ; le Core ne demande rien tant qu'aucune n'est publiée. */
export async function acceptTerms(version: string): Promise<void> {
  const clean = version.trim()
  if (!clean || clean.length > 16 || /\s/.test(clean)) throw new Error('Version des conditions invalide.')
  await apiClient.post('/api/v1/users/me/terms', { version: clean })
}

export async function sendSupportMessage(body: string): Promise<void> {
  await apiClient.post('/api/v1/users/me/support-message', { body: body.trim() })
}

export type IdentityDocumentType = 'NATIONAL_ID' | 'PASSPORT' | 'DRIVING_LICENSE' | 'RESIDENCE_PERMIT'

export const IDENTITY_DOCUMENT_TYPES: IdentityDocumentType[] = ['NATIONAL_ID', 'PASSPORT', 'DRIVING_LICENSE', 'RESIDENCE_PERMIT']

/** La pièce est déposée dans le stockage privé du Kernel ; l'administration la lit par URL signée. */
export async function submitIdentityDocument(file: File, documentType: IdentityDocumentType, actorType: 'FREELANCER' | 'PERMANENT_DELIVERER' = 'FREELANCER'): Promise<void> {
  const form = new FormData()
  form.append('file', file)
  const uploaded = await apiClient.post('/api/v1/media/evidence', form, { params: { documentType, public: false } })
  const fileId = uploaded.data?.fileId ?? uploaded.data?.data?.fileId
  if (!fileId) throw new Error('Le dépôt de la pièce n’a pas renvoyé d’identifiant.')
  await apiClient.post('/api/v1/kyc/submit', { documentUrl: `evidence:${fileId}`, documentType }, { params: { actorType } })
}
