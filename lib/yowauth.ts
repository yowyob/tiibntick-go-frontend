/**
 * Création de compte déléguée au portail Yowyob (https://yowauth.yowyob.com).
 *
 * Le portail gère seul : formulaire, captcha, règles de mot de passe/username,
 * vérification d'email. TiiBnTick ne crée plus de compte Kernel lui-même ; il se contente
 * d'ouvrir le portail, puis le compte créé se connecte via /login (passerelle Core), où
 * le profil TiiBnTick (livreur ou client) est créé à la première connexion.
 *
 * Mode « enregistré » (optionnel) : si NEXT_PUBLIC_YOWAUTH_CLIENT_ID est défini, on passe
 * `client_id`/`redirect_uri`/`state` au portail, qui revient sur /auth/yowauth/callback.
 * Ce mode exige que l'application soit enregistrée côté portail (sinon `redirect_uri_not_allowed`).
 */
export type TntRole = 'client' | 'freelancer'

export const YOWAUTH_URL = (process.env.NEXT_PUBLIC_YOWAUTH_URL || 'https://yowauth.yowyob.com').replace(/\/+$/, '')
export const YOWAUTH_CLIENT_ID = process.env.NEXT_PUBLIC_YOWAUTH_CLIENT_ID || ''

/** Rôle souhaité à l'inscription, conservé jusqu'à la première connexion (création du profil). */
export const PENDING_ROLE_KEY = 'tnt.pendingRole'
export const SIGNUP_STATE_KEY = 'tnt.yowauthState'
export const SIGNUP_CHANNEL = 'tnt-yowauth-signup'

export function readPendingRole(): TntRole | null {
  if (typeof window === 'undefined') return null
  const v = window.localStorage.getItem(PENDING_ROLE_KEY)
  return v === 'client' || v === 'freelancer' ? v : null
}

export function writePendingRole(role: TntRole | null) {
  if (typeof window === 'undefined') return
  if (role) window.localStorage.setItem(PENDING_ROLE_KEY, role)
  else window.localStorage.removeItem(PENDING_ROLE_KEY)
}

/** Adresse du portail ouvrant directement l'onglet « Créer un compte ». */
export function buildSignupUrl(): { url: string; state?: string } {
  const url = new URL(`${YOWAUTH_URL}/login`)
  url.searchParams.set('mode', 'signup')
  if (!YOWAUTH_CLIENT_ID) return { url: url.toString() }

  const state = crypto.randomUUID()
  window.localStorage.setItem(SIGNUP_STATE_KEY, state)
  url.searchParams.set('client_id', YOWAUTH_CLIENT_ID)
  url.searchParams.set('redirect_uri', `${window.location.origin}/auth/yowauth/callback`)
  url.searchParams.set('state', state)
  return { url: url.toString(), state }
}
