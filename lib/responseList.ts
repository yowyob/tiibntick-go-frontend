/**
 * The list carried by a Core response, whatever wraps it. A `Flux` endpoint answers a JSON array, but a gateway,
 * a content negotiation quirk or an envelope can hand back `{data|content|items|results: [...]}`, a JSON string,
 * NDJSON text or one bare object; reading those as "not a list" made catalogues look empty and crashed
 * `suggestions.map`. Never throws, always returns an array.
 */
export function extractList(body: unknown): unknown[] {
  if (Array.isArray(body)) return body
  if (typeof body === 'string') {
    const text = body.trim()
    if (!text) return []
    try {
      return extractList(JSON.parse(text))
    } catch {
      // NDJSON / one JSON document per line
      const rows: unknown[] = []
      for (const line of text.split('\n')) {
        const l = line.trim().replace(/^data:\s*/, '')
        if (!l) continue
        try { rows.push(JSON.parse(l)) } catch { /* not JSON: ignore the line */ }
      }
      return rows
    }
  }
  if (body && typeof body === 'object') {
    const o = body as Record<string, unknown>
    for (const key of ['data', 'content', 'items', 'results']) {
      if (Array.isArray(o[key])) return o[key] as unknown[]
      if (o[key] && typeof o[key] === 'object') {
        const inner = extractList(o[key])
        if (inner.length) return inner
      }
    }
    // One bare object standing for a list of one
    if (o.address || o.street || o.city || o.templateCode) return [o]
  }
  return []
}

