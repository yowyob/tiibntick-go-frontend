/**
 * Language rules shared by the server (first paint) and the browser (switching).
 * Mirrors the Core: two public codes, `fr` and `en`, regional tags fold into them, French is the default.
 */
export const LANGUAGES = ['fr', 'en'] as const
export type Language = (typeof LANGUAGES)[number]

export const DEFAULT_LANGUAGE: Language = 'fr'
/** Cookie that remembers the visitor's language before (and after) they sign in. */
export const LANGUAGE_COOKIE = 'tnt_lang'
export const LANGUAGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/** Native names shown in the switcher (never translated: a reader must recognise their own language). */
export const LANGUAGE_LABELS: Record<Language, string> = { fr: 'Français', en: 'English' }

/** `fr`, `fr-CM`, `EN_us`, `pidgin` → `fr` | `en`; anything else → `null`. */
export function toLanguage(tag: string | null | undefined): Language | null {
  if (!tag) return null
  const primary = tag.trim().toLowerCase().replace('_', '-').split('-')[0]
  if (primary === 'fr') return 'fr'
  if (primary === 'en' || primary === 'pidgin') return 'en'
  return null
}

/** Best supported language of an `Accept-Language` header, honouring q-values; `null` when none matches. */
export function fromAcceptLanguage(header: string | null | undefined): Language | null {
  if (!header) return null
  let best: Language | null = null
  let bestQ = -1
  for (const part of header.split(',')) {
    const [range, ...params] = part.trim().split(';')
    const language = toLanguage(range)
    if (!language) continue
    let q = 1
    for (const p of params) {
      const m = p.trim().match(/^q=([0-9.]+)$/)
      if (m) q = Number.isFinite(Number(m[1])) ? Number(m[1]) : 0
    }
    if (q > bestQ) {
      best = language
      bestQ = q
    }
  }
  return best
}

/** The order the platform uses everywhere: saved choice (cookie) → browser language → French. */
export function resolveLanguage(input: { cookie?: string | null; acceptLanguage?: string | null }): Language {
  return toLanguage(input.cookie) ?? fromAcceptLanguage(input.acceptLanguage) ?? DEFAULT_LANGUAGE
}
