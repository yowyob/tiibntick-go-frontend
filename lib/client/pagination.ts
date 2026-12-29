/**
 * Listes fenêtrées du Core (audit 2026-12-25) : toute lecture qui renvoyait une liste complète est bornée (100 lignes par
 * défaut, 200 au plus). Le Core le dit par `X-Page-Limit`, `X-Page-Offset` et `X-Has-More: true` tant qu'il reste des
 * lignes. Un écran qui lit « la liste » ne doit pas la voir tronquée sans le savoir : on enchaîne les fenêtres.
 * Le plafond de pages empêche une boucle sans fin si le Core répond toujours « il en reste ».
 */
export const MAX_FOLLOWED_PAGES = 10

type Headers = Record<string, unknown> | { get?: (name: string) => unknown } | undefined

function header(headers: Headers, name: string): string | undefined {
  if (!headers) return undefined
  const h = headers as { get?: (n: string) => unknown } & Record<string, unknown>
  const v = typeof h.get === 'function' ? h.get(name) : h[name] ?? h[name.toLowerCase()]
  return v == null ? undefined : String(v)
}

export const hasMore = (headers: Headers): boolean => header(headers, 'x-has-more')?.toLowerCase() === 'true'

/** Décalage de la fenêtre suivante : `X-Page-Offset` + lignes reçues. */
export function nextOffset(headers: Headers, received: number): number {
  const current = Number(header(headers, 'x-page-offset') ?? 0)
  return (Number.isFinite(current) ? current : 0) + received
}

/**
 * Concatène les fenêtres suivantes d'une liste. `readPage(offset)` lit la fenêtre qui commence à `offset` et rend ses
 * lignes avec les en-têtes de la réponse. S'arrête quand `X-Has-More` n'est plus `true`, quand une fenêtre est vide, ou
 * au plafond de pages.
 */
export async function followWindows<T>(
  first: { rows: T[]; headers: Headers },
  readPage: (offset: number) => Promise<{ rows: T[]; headers: Headers }>,
  maxPages = MAX_FOLLOWED_PAGES,
): Promise<T[]> {
  const all = [...first.rows]
  let page = first
  for (let n = 1; n < maxPages && hasMore(page.headers) && page.rows.length > 0; n++) {
    page = await readPage(nextOffset(page.headers, page.rows.length))
    all.push(...page.rows)
  }
  return all
}
