import apiClient from '@/lib/axios'

/**
 * Identité personnelle (prénom, nom, téléphone) du compte courant.
 * Stockée dans le Kernel ; le Core relaie `PUT /api/actors/me/identity` avec le jeton de l'utilisateur.
 * L'e-mail et le mot de passe restent gérés par le portail yowauth.
 */
export interface IdentityUpdate {
  firstName?: string
  lastName?: string
  phoneNumber?: string
}

export interface IdentitySummary {
  actorId?: string
  displayName?: string
  phoneNumber?: string
  email?: string
  firstName?: string
  lastName?: string
}

/** Déballe l'enveloppe `ApiResponse` du Core (`{ success, data }`) quand elle est présente. */
export function unwrap<T>(body: any): T {
  return (body && typeof body === 'object' && 'data' in body && 'success' in body ? body.data : body) as T
}

export async function updateMyIdentity(update: IdentityUpdate): Promise<IdentitySummary> {
  const res = await apiClient.put('/api/v1/actors/me/identity', update)
  return unwrap<IdentitySummary>(res.data)
}

export async function getMyIdentity(): Promise<IdentitySummary | null> {
  try {
    const res = await apiClient.get('/api/v1/actors/me/identity')
    return unwrap<IdentitySummary>(res.data)
  } catch (e: any) {
    if (e?.response?.status === 404) return null
    throw e
  }
}

/**
 * Invalide la session côté serveur (jeton d'accès + refresh token) via le BFF : directement auprès du Kernel pour une
 * session ouverte par SSO (`via: 'sso'`), par la passerelle Core sinon.
 * Meilleur effort : la sortie locale ne dépend jamais du réseau. Rend l'adresse de Yowyob One ID où fermer aussi sa session
 * quand le SSO est configuré (sinon la personne serait reconnectée en silence au prochain clic sur « Connexion »).
 */
export async function serverLogout(
  accessToken?: string | null,
  refreshToken?: string | null,
  via?: 'sso',
): Promise<string | undefined> {
  if (!accessToken) return undefined
  try {
    const res = await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ refreshToken: refreshToken || undefined, via }),
      keepalive: true,
    })
    const data = await res.json().catch(() => null)
    return typeof data?.redirect === 'string' ? data.redirect : undefined
  } catch {
    return undefined
  }
}
