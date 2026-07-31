import type { AuthSession, LoginContextOption } from '@/lib/auth-mapper'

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
    throw new Error(data?.message || `Erreur auth (${res.status})`)
  }
  return data as T
}

export type { AuthSession, LoginContextOption }

export type LoginResult =
  | { needsContextSelection: false; session: AuthSession }
  | {
      needsContextSelection: true
      selectionToken: string
      expiresInSeconds?: number
      contexts: LoginContextOption[]
    }

export type RegisterPayload = {
  role: 'client' | 'freelancer'
  firstName: string
  lastName: string
  email: string
  password: string
  phone?: string
  username?: string
  /** Continuation after multi-context signup UI */
  signUpSelectionToken?: string
  contextId?: string
  tenantId?: string
  organizationId?: string
}

export type RegisterResult =
  | {
      needsSignUpContextSelection: true
      selectionToken: string
      expiresInSeconds?: number
      contexts: LoginContextOption[]
    }
  | {
      needsLoginContextSelection: true
      accountCreated: true
      selectionToken: string
      contexts: LoginContextOption[]
    }
  | {
      needsContextSelection?: false
      session: AuthSession
      profileWarning?: string
      kernelSignUp?: unknown
      accountCreated?: boolean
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
}): Promise<AuthSession> => {
  return bffPost<AuthSession>('/select-context', payload)
}

export const refreshSession = async (refreshToken: string) => {
  return bffPost<{
    accessToken: string
    refreshToken?: string
    expiresInSeconds?: number
  }>('/refresh', { refreshToken })
}

/** Inscription bout-en-bout (Kernel sign-up + login + profil Core) */
export const register = async (payload: RegisterPayload): Promise<RegisterResult> => {
  return bffPost<RegisterResult>('/register', payload)
}

export const discoverSignUpContexts = async (organizationCode?: string) => {
  return bffPost<{
    selectionToken: string
    expiresInSeconds?: number
    contexts: LoginContextOption[]
  }>('/discover-sign-up-contexts', organizationCode ? { organizationCode } : {})
}

/** Étape 6 : créer profil client / freelancer sur Core */
export const ensureBusinessProfile = async (payload: {
  role: 'client' | 'freelancer'
  accessToken: string
  tenantId?: string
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
