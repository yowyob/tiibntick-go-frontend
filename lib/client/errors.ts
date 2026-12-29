import { translate } from '@/lib/i18n/global'

/** Lecture d'une erreur de requête (axios ou Error ordinaire), sans dépendre d'axios dans les composants. */

type AxiosLike = { response?: { status?: number; data?: unknown; headers?: Record<string, unknown> }; code?: string; message?: string }

export function errorStatus(err: unknown): number | undefined {
  const e = err as AxiosLike | undefined
  if (!e) return undefined
  if (typeof e.response?.status === 'number') return e.response.status
  // Pas de réponse du tout : réseau coupé, délai dépassé ou service injoignable.
  if (e.code === 'ERR_NETWORK' || e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT') return 0
  return undefined
}

/** Message du serveur quand il y en a un, sinon celui de l'erreur, sinon `fallback`. */
export function errorText(err: unknown, fallback = ''): string {
  const typed = coreErrorText(err)
  if (typed) return typed
  const e = err as AxiosLike | undefined
  const data = e?.response?.data
  if (typeof data === 'string' && data.trim() && !data.trim().startsWith('<')) return data.trim().slice(0, 300)
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>
    // Enveloppe d'erreur du Core (`ApiResponse.error`) : { status, error: { code, message } }. C'est la forme des refus de
    // permission (« Access denied: permission 'announcement:create' is required. ») : sans cette lecture, l'écran n'affichait
    // que « Request failed with status code 403 » et la cause réelle restait invisible.
    const nested = d.error && typeof d.error === 'object' ? (d.error as Record<string, unknown>) : null
    if (nested && typeof nested.message === 'string' && nested.message.trim()) return nested.message.trim()
    for (const key of ['message', 'detail', 'error_description', 'error', 'title']) {
      const v = d[key]
      if (typeof v === 'string' && v.trim()) {
        const violations = Array.isArray(d.violations) ? (d.violations as unknown[]).map(String) : []
        return violations.length ? `${v.trim()} — ${violations.join(' ; ')}` : v.trim()
      }
    }
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

/** Codes d'erreur typés du Core (audit 2026-12-25) qui ont un texte à eux. */
const CORE_CODES = new Set([
  'RATE_LIMITED', 'RELAY_CLOSED', 'RELAY_FULL', 'PROOF_REQUIRED', 'COD_ABOVE_CEILING', 'COD_TOO_LATE', 'COD_NOT_ALLOWED',
  'CASH_CLOSURE_REQUIRED', 'NOTHING_TO_CLOSE', 'MIXED_CURRENCIES', 'COMPENSATION_ABOVE_CEILING', 'ADMIN_JOURNAL_UNAVAILABLE',
  'OFFLINE_CALLER_MISMATCH',
])

/** Code stable et propriétés d'une erreur du Core : à la racine, dans `properties`, ou dans l'enveloppe `error`. */
export function coreProblem(err: unknown): { code: string; props: Record<string, unknown> } | null {
  const data = (err as AxiosLike | undefined)?.response?.data
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const nested = d.error && typeof d.error === 'object' ? (d.error as Record<string, unknown>) : {}
  const props = (d.properties && typeof d.properties === 'object' ? d.properties : {}) as Record<string, unknown>
  const code = [d.code, props.code, nested.code].find((c): c is string => typeof c === 'string' && c.length > 0)
  return code ? { code, props: { ...d, ...nested, ...props } } : null
}

/** Secondes d'attente demandées par un 429 (`Retry-After`), 60 par défaut. */
export function retryAfterSeconds(err: unknown): number {
  const h = (err as AxiosLike | undefined)?.response?.headers
  const raw = h ? (typeof (h as { get?: unknown }).get === 'function' ? (h as unknown as { get(n: string): unknown }).get('retry-after') : h['retry-after']) : undefined
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? Math.min(Math.ceil(n), 3600) : 60
}

/**
 * Texte lisible d'un refus typé du Core (relais fermé ou plein, preuve exigée, caisse, contre-remboursement, trop de
 * demandes…) dans la langue active ; `null` pour toute autre erreur.
 */
export function coreErrorText(err: unknown): string | null {
  if (errorStatus(err) === 429) return translate('errors.core.RATE_LIMITED', { seconds: retryAfterSeconds(err) })
  const problem = coreProblem(err)
  if (!problem || !CORE_CODES.has(problem.code)) return null
  const { code, props } = problem
  if (code === 'RATE_LIMITED') return translate('errors.core.RATE_LIMITED', { seconds: retryAfterSeconds(err) })
  if (code === 'RELAY_CLOSED') {
    const next = typeof props.nextOpening === 'string' ? props.nextOpening : ''
    const when = next ? new Date(next) : null
    const reopens = when && !Number.isNaN(when.getTime()) ? translate('errors.core.RELAY_CLOSED_reopens', { when: when.toLocaleString() }) : ''
    return translate('errors.core.RELAY_CLOSED', { reopens }).trim()
  }
  if (code === 'RELAY_FULL') return translate('errors.core.RELAY_FULL', { capacity: props.capacity ?? '' })
  return translate(`errors.core.${code}`)
}
