/**
 * Le Core envoie ses instants en secondes depuis 1970, avec décimales (ex. 1798708778.915416), alors que le contrat
 * OpenAPI les annonce en texte ISO. Les écrans les traitent comme du texte ISO (`new Date(x)`, `Date.parse(x)`) : lus tels
 * quels, un nombre de secondes donne une date de janvier 1970 ou « Invalid Date ». On les convertit une fois, à l'arrivée
 * de la réponse, pour tous les champs dont le nom finit par « At » (createdAt, updatedAt, respondedAt, issuedAt…).
 */
const MAX_DEPTH = 8

/** Instant en secondes (1973 → 5138) ou en millisecondes, rien d'autre : un montant ou un compteur n'est jamais touché. */
function toIso(n: number): string | null {
  if (!Number.isFinite(n)) return null
  const ms = n >= 1e8 && n < 1e11 ? n * 1000 : n >= 1e11 && n < 1e14 ? n : null
  return ms == null ? null : new Date(ms).toISOString()
}

export function normalizeCoreDates<T>(value: T, depth = 0): T {
  if (depth > MAX_DEPTH || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) value[i] = normalizeCoreDates(value[i], depth + 1)
    return value
  }
  const record = value as Record<string, unknown>
  for (const key of Object.keys(record)) {
    const v = record[key]
    if (typeof v === 'number' && /At$/.test(key)) {
      const iso = toIso(v)
      if (iso) record[key] = iso
    } else if (v !== null && typeof v === 'object') {
      record[key] = normalizeCoreDates(v, depth + 1)
    }
  }
  return value
}
