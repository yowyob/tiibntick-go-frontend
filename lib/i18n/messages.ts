import type { Language } from './config'
import { DEFAULT_LANGUAGE } from './config'
import { formatMessage, type Params } from './format'

/** Texts by namespace: `{ common: { 'action.save': 'Enregistrer' }, go: { ... } }`. Same shape as the Core bundle. */
export type Bundle = Record<string, Record<string, string>>

/** Namespaces this app reads, in lookup order: its own, then the ones shared by every TiiBnTick platform. */
export const APP_NAMESPACES = ['go', 'common'] as const

/** Merge `over` on top of `base` namespace by namespace (the Core bundle refines the embedded one). */
export function mergeBundles(base: Bundle, over: Bundle | null | undefined): Bundle {
  if (!over) return base
  const out: Bundle = {}
  for (const ns of new Set([...Object.keys(base), ...Object.keys(over)])) {
    out[ns] = { ...(base[ns] ?? {}), ...(over[ns] ?? {}) }
  }
  return out
}

/** Looks a key up: `ns:key` addresses a namespace, a bare key searches `go` then `common`. */
export function lookup(bundle: Bundle, key: string): string | undefined {
  const colon = key.indexOf(':')
  if (colon > 0) {
    return bundle[key.slice(0, colon)]?.[key.slice(colon + 1)]
  }
  for (const ns of APP_NAMESPACES) {
    const found = bundle[ns]?.[key]
    if (found !== undefined) return found
  }
  return undefined
}

/**
 * Builds the `t` function of a reader. A key missing in their language shows the French text rather than a
 * raw key; a key missing everywhere shows the key itself (and is reported once, so it is found and fixed).
 */
export function createTranslator(
  language: Language,
  bundle: Bundle,
  fallback: Bundle | null,
  onMissing?: (key: string) => void,
) {
  return (key: string, params?: Params): string => {
    const template = lookup(bundle, key) ?? (fallback ? lookup(fallback, key) : undefined)
    if (template === undefined) {
      onMissing?.(key)
      return key
    }
    // Render in the reader's language even for a fallback text, so numbers and dates stay theirs.
    return formatMessage(template, language, params)
  }
}

export type Translator = ReturnType<typeof createTranslator>

export { DEFAULT_LANGUAGE }
