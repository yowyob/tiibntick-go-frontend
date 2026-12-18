import { translate } from '@/lib/i18n/global'
import type { AuthSession, LoginContextOption, MfaChallenge, ProfileInfo } from '@/lib/auth-mapper'
import { AuthHttpError } from '@/lib/session-refresh'

const BFF = '/api/auth'

async function bffPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BFF}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  })

  let data: any = null
  try {
    data = await res.json()
  } catch {
    data = null
  }

  if (!res.ok) {
    throw new AuthHttpError(data?.message || translate('services.authservice.erreur_auth', { status: res.status }), res.status)
  }
  return data as T
}

export type { AuthSession, LoginContextOption, MfaChallenge }

/** Session ouverte (profil métier rattaché côté serveur). */
export type SessionResult = {
  needsContextSelection?: false
  needsMfa?: false
  session: AuthSession
  /** Aucun profil TiiBnTick (client/livreur) n'existe encore pour ce compte. */
  profileMissing?: boolean
  /** La lecture/création du profil a échoué (le compte reste connecté). */
  profileWarning?: string
}

export type LoginResult =
  | SessionResult
  | MfaChallenge
  | {
      needsContextSelection: true
      selectionToken: string
      expiresInSeconds?: number
      contexts: LoginContextOption[]
    }

export function isMfaChallenge(r: unknown): r is MfaChallenge {
  return !!r && (r as MfaChallenge).needsMfa === true
}

/** Discover + auto-select si un seul contexte */
export const login = async (email: string, password: string): Promise<LoginResult> => {
  return bffPost<LoginResult>('/login', { email, password })
}

export const discoverContexts = async (email: string, password: string) => {
  return bffPost<{
    selectionToken: string
    expiresInSeconds?: number
    contexts: LoginContextOption[]
  }>('/discover-contexts', { email, password })
}

export const selectContext = async (payload: {
  selectionToken: string
  contextId: string
  organizationId?: string
  /** Inscription : rôle voulu + création du profil après connexion. */
  role?: 'client' | 'freelancer'
  createProfile?: boolean
}): Promise<SessionResult | MfaChallenge> => {
  return bffPost<SessionResult | MfaChallenge>('/select-context', payload)
}

/** Valide le code MFA reçu (par email) pour terminer la connexion. */
export const confirmMfa = async (payload: {
  mfaToken: string
  code: string
  role?: 'client' | 'freelancer'
  createProfile?: boolean
}): Promise<SessionResult> => {
  return bffPost<SessionResult>('/mfa-confirm', payload)
}

export type ForgotPasswordResult =
  | { sent: true }
  | {
      needsContextSelection: true
      selectionToken: string
      contexts: { contextId: string; label: string }[]
    }

/** Étapes 1-2 : l'email part directement, sauf si plusieurs comptes correspondent (choix requis). */
export const forgotPassword = async (email: string): Promise<ForgotPasswordResult> => {
  return bffPost<ForgotPasswordResult>('/forgot-password', { principal: email })
}

/** Étape 2 après choix du compte quand plusieurs correspondent. */
export const issuePasswordReset = async (selectionToken: string, contextId: string): Promise<void> => {
  await bffPost<{ sent: boolean }>('/password-reset-issue', { selectionToken, contextId })
}

export const resetPassword = async (resetToken: string, newPassword: string): Promise<void> => {
  await bffPost<{ reset: boolean }>('/reset-password', { resetToken, newPassword })
}

/** `via: 'sso'` : session ouverte par Yowyob One ID, à renouveler auprès du Kernel avec l'application cliente de ce front. */
export const refreshSession = async (refreshToken: string, via?: 'sso') => {
  return bffPost<{
    accessToken: string
    refreshToken?: string
    expiresInSeconds?: number
  }>('/refresh', { refreshToken, via })
}

/** Étape 6 : créer profil client / freelancer sur Core */
export const ensureBusinessProfile = async (payload: {
  role: 'client' | 'freelancer'
  accessToken: string
  tenantId?: string
  /** Langue choisie avant la création (fr | en) ; à défaut, la langue déjà choisie par le visiteur. */
  preferredLanguage?: string
}) => {
  return bffPost<{
    clientId?: string
    deliveryPersonId?: string
    actorId?: string
    tenantId?: string
  }>('/ensure-profile', payload)
}

/** @deprecated use AuthSession — kept for gradual migration */
export type AuthResponse = AuthSession

/** Relit les profils métier du compte (Core `/me`) avec note et ancienneté réelles. */
export async function fetchProfilesInfo(accessToken: string): Promise<ProfileInfo[]> {
  const res = await fetch(`${BFF}/profiles`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    cache: 'no-store',
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.message || translate('services.authservice.lecture_des_profils_impossible', { status: res.status }))
  return Array.isArray(data?.profiles) ? (data.profiles as ProfileInfo[]) : []
}
