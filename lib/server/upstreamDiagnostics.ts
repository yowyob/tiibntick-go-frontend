/**
 * Aides de diagnostic côté serveur (journal du processus Next, jamais renvoyées au navigateur) : quand le Core ou le
 * Kernel refuse un appel, on veut savoir si le jeton était en cause (expiré, autre émetteur, autre espace).
 */

const MAX_BODY = 300

/** Une ligne lisible : statut + début du corps (détail du Core ou du Kernel), sans retour à la ligne. */
export function summarizeUpstreamError(status: number, body: string): string {
  const flat = body.replace(/\s+/g, ' ').trim()
  return `HTTP ${status}${flat ? `: ${flat.length > MAX_BODY ? `${flat.slice(0, MAX_BODY)}…` : flat}` : ''}`
}

/**
 * Revendications utiles d'un jeton d'accès, sans la signature ni l'identité (ni `sub`, ni e-mail, ni noms) :
 * émetteur, audience, client, espace (`tid`), validité restante. `null` si ce n'est pas un JWT lisible.
 * Le jeton n'est PAS vérifié ici : c'est une lecture de la charge utile, pour le journal seulement.
 */
export function describeToken(authorization: string | null | undefined, now: number = Date.now()): string | null {
  const raw = String(authorization ?? '').replace(/^Bearer\s+/i, '').trim()
  const parts = raw.split('.')
  if (parts.length !== 3) return null
  try {
    const claims = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
    const pick = (v: unknown) => (Array.isArray(v) ? v.join(',') : v == null ? '-' : String(v))
    const exp = typeof claims.exp === 'number' ? claims.exp : null
    const left = exp == null ? '?' : `${Math.round(exp - now / 1000)}s`
    // Taille du jeton et des deux plus gros blocs (nom + nombre de caractères, jamais la valeur) : un jeton trop gros
    // fait refuser l'appel (431) par le service cartographique.
    const sizes = Object.entries(claims as Record<string, unknown>)
      .map(([k, v]) => [k, JSON.stringify(v ?? '').length] as const)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([k, n]) => `${k}:${n}`)
      .join(',')
    return `iss=${pick(claims.iss)} aud=${pick(claims.aud)} azp=${pick(claims.azp ?? claims.client_id)} typ=${pick(claims.typ ?? claims.token_type)} tid=${pick(claims.tid)} expiresIn=${left} len=${raw.length} biggest=${sizes}`
  } catch {
    return null
  }
}

/** Un refus qui peut venir du jeton : 403, ou 502 « Le Kernel a répondu 401/403 ». */
export function tokenMayBeAtFault(status: number, body: string): boolean {
  return status === 401 || status === 403 || (status === 502 && /Kernel answered HTTP (401|403)|HTTP 431/.test(body))
}

const QUIET = new Set([404])

/** Journalise un échec d'appel au Core : raison + (si le jeton peut être en cause) ses revendications. */
export function logCoreFailure(scope: string, method: string, path: string, status: number, body: string, authorization?: string | null): void {
  if (status < 400 || QUIET.has(status)) return
  const token = tokenMayBeAtFault(status, body) ? describeToken(authorization) : null
  console.warn(`[${scope}] ${method} ${path} -> ${summarizeUpstreamError(status, body)}${token ? ` | token ${token}` : ''}`)
}
