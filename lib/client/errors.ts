/** Lecture d'une erreur de requête (axios ou Error ordinaire), sans dépendre d'axios dans les composants. */

type AxiosLike = { response?: { status?: number; data?: unknown }; code?: string; message?: string }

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
