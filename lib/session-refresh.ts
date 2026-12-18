import { decodeJwtClaims } from '@/lib/auth-mapper'

/**
 * Logique pure du maintien de session (sans React ni navigateur), pour pouvoir la tester.
 *
 * Le jeton d'accès Kernel dure ~15 min ; le refreshToken permet d'en obtenir un nouveau sans reconnexion.
 * Règles :
 *  - on renouvelle AVANT l'expiration (marge), pas après un 401 ;
 *  - une erreur transitoire (réseau coupé, Core/Kernel indisponible, 5xx) ne déconnecte jamais : on réessaie ;
 *  - seul un refus définitif du refreshToken (400/401/403) met fin à la session.
 */

/** Renouveler dès qu'il reste moins que cette marge avant l'expiration. */
export const REFRESH_LEEWAY_MS = 2 * 60_000
/** Fréquence de la vérification périodique (les timers longs sont gelés en onglet inactif / veille). */
export const REFRESH_CHECK_INTERVAL_MS = 30_000

/** Erreur HTTP de l'API d'authentification, avec son statut (absent = erreur réseau). */
export class AuthHttpError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = 'AuthHttpError'
  }
}

/** Date d'expiration (ms epoch) du JWT, ou null s'il n'en porte pas. */
export function tokenExpiryMs(token: string | null | undefined): number | null {
  if (!token) return null
  const exp = Number(decodeJwtClaims(token).exp)
  return Number.isFinite(exp) && exp > 0 ? exp * 1000 : null
}

/** Vrai si le jeton est expiré ou expire dans moins de `leewayMs`. Un jeton sans `exp` n'est jamais renouvelé d'office. */
export function needsRefresh(token: string | null | undefined, now = Date.now(), leewayMs = REFRESH_LEEWAY_MS): boolean {
  const exp = tokenExpiryMs(token)
  return exp !== null && exp - now <= leewayMs
}

/** Refus définitif : le refreshToken est invalide / expiré / révoqué, inutile de réessayer. */
export function isDefinitiveRejection(err: unknown): boolean {
  const status = err instanceof AuthHttpError ? err.status : (err as any)?.status
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429
}

export interface RetryOptions {
  retries?: number
  baseDelayMs?: number
  sleep?: (ms: number) => Promise<void>
}

/**
 * Exécute `attempt` avec réessais (backoff exponentiel) sur les erreurs transitoires.
 *  - succès → la valeur ;
 *  - refus définitif → `null` (la session est perdue) ;
 *  - erreurs transitoires épuisées → relance l'erreur (l'appelant NE doit PAS déconnecter l'utilisateur).
 */
export async function refreshWithRetry<T>(attempt: () => Promise<T>, opts: RetryOptions = {}): Promise<T | null> {
  const { retries = 3, baseDelayMs = 1_000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = opts
  let last: unknown
  for (let i = 0; i <= retries; i++) {
    try {
      return await attempt()
    } catch (err) {
      if (isDefinitiveRejection(err)) return null
      last = err
      if (i < retries) await sleep(baseDelayMs * 2 ** i)
    }
  }
  throw last
}
