import { logCoreFailure, summarizeUpstreamError } from '@/lib/server/upstreamDiagnostics'
import { NextRequest, NextResponse } from 'next/server'
import { getCoreUrl } from '@/lib/server/tnt-gateway'

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
])

/**
 * En-têtes du navigateur à ne pas transmettre au Core : le proxy est un appel de serveur à serveur, pas une requête
 * cross-origin. Le Core en ligne répond 403 (corps vide) à toute requête portant un `Origin` qu'il n'autorise pas, et
 * le navigateur en met un sur chaque requête d'écriture (PUT/POST/DELETE) même vers la même origine : photo de profil,
 * langue du compte… échouaient en 403 depuis un autre domaine que ceux de CORS_ALLOWED_ORIGINS (dont localhost).
 */
const BROWSER_ONLY = new Set([
  'origin', 'referer', 'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest',
  // La compression se négocie entre ce serveur et le Core (fetch décompresse seul), pas avec le navigateur.
  'accept-encoding',
])

/**
 * En-têtes de la réponse Core à ne pas relayer. `fetch` (undici) décompresse déjà le corps gzip/br du Core
 * (`server.compression`, réponses > 2 Ko) : relayer `content-encoding: gzip` ferait décoder deux fois le
 * corps par le navigateur (ERR_CONTENT_DECODING_FAILED → « Network Error » côté axios).
 */
const DECODED_BY_FETCH = new Set(['content-encoding'])

/**
 * A read can safely be replayed once when the connection to the Core fails outright (refused, reset, DNS):
 * that is what a Core restart or a rolling deploy looks like for a few hundred milliseconds. Writes are never
 * replayed — a request that failed mid-way may already have been applied.
 */
export async function sendWithRetry(
  send: () => Promise<Response>,
  method: string,
  retryDelayMs = 400,
): Promise<Response> {
  try {
    return await send()
  } catch (err) {
    const m = method.toUpperCase()
    if (m !== 'GET' && m !== 'HEAD') throw err
    await new Promise((r) => setTimeout(r, retryDelayMs))
    return send()
  }
}

/**
 * Forward a browser request to TiiBnTick Core (server-side), preserving
 * Authorization / X-Tenant-Id and multipart boundaries.
 */
export async function proxyToCore(req: NextRequest, coreAbsolutePath: string): Promise<NextResponse> {
  const core = getCoreUrl()
  if (!core) {
    return NextResponse.json(
      { message: 'TNT_CORE_URL / NEXT_PUBLIC_API_URL is missing on the server.' },
      { status: 500 },
    )
  }

  const path = coreAbsolutePath.startsWith('/') ? coreAbsolutePath : `/${coreAbsolutePath}`
  const target = new URL(`${core}${path}`)
  req.nextUrl.searchParams.forEach((value, key) => {
    target.searchParams.set(key, value)
  })

  const headers = new Headers()
  req.headers.forEach((value, key) => {
    const lower = key.toLowerCase()
    if (HOP_BY_HOP.has(lower) || BROWSER_ONLY.has(lower)) return
    if (lower === 'cookie') return
    headers.set(key, value)
  })

  const method = req.method.toUpperCase()
  const hasBody = method !== 'GET' && method !== 'HEAD'

  let body: ArrayBuffer | undefined
  if (hasBody) {
    body = await req.arrayBuffer()
  }

  const send = () =>
    fetch(target.toString(), {
      method,
      headers,
      body: hasBody ? body : undefined,
      cache: 'no-store',
      redirect: 'manual',
    })

  let upstream: Response
  try {
    upstream = await sendWithRetry(send, method)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Core connection impossible'
    const cause = (err as { cause?: { code?: string } } | null)?.cause?.code
    return NextResponse.json(
      { message: `Proxy Core: ${message}${cause ? ` (${cause})` : ''}`, code: 'CORE_UNREACHABLE' },
      { status: 502 },
    )
  }

  await logUpstreamFailure(method, target.pathname, upstream, headers.get('authorization'))

  const out = new Headers()
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase()
    if (HOP_BY_HOP.has(lower) || DECODED_BY_FETCH.has(lower)) return
    // Avoid leaking upstream CORS; browser talks same-origin to Next.
    if (lower.startsWith('access-control-')) return
    out.set(key, value)
  })

  // Flux temps réel (SSE…) : relayés au fil de l'eau. Tout le reste est lu en entier avant d'être renvoyé : un corps
  // décompressé puis relayé en flux est arrivé tronqué au navigateur (catalogue de modèles tarifaires coupé en plein
  // JSON, donc illisible et affiché comme vide) alors que le relais de la plateforme d'administration, qui lit la
  // réponse entière, n'a pas ce défaut.
  const type = (upstream.headers.get('content-type') || '').toLowerCase()
  const streaming = type.includes('text/event-stream') || type.includes('application/x-ndjson') || type.includes('stream+json')
  const noBody = upstream.status === 204 || upstream.status === 205 || upstream.status === 304 || method === 'HEAD'
  const payload = streaming ? upstream.body : noBody ? null : await upstream.arrayBuffer()

  return new NextResponse(payload, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: out,
  })
}


/** Réponses normales (session expirée, ressource absente) : pas une panne à journaliser dans le proxy. */
const QUIET_STATUSES = new Set([401, 404])

export { summarizeUpstreamError }

/**
 * Journalise la cause d'un échec du Core (4xx/5xx hors 401/404). Sans cela le journal ne montre que « 502 » alors que le
 * Core y met la raison (« The Kernel answered HTTP 401 ») et que le navigateur seul la voit. Le corps est lu sur une
 * copie : la réponse relayée n'est pas touchée, et les flux (SSE) répondent 200 donc ne passent jamais ici.
 */
async function logUpstreamFailure(method: string, path: string, upstream: Response, authorization: string | null): Promise<void> {
  if (upstream.status < 400 || QUIET_STATUSES.has(upstream.status)) return
  try {
    logCoreFailure('core-proxy', method, path, upstream.status, await upstream.clone().text(), authorization)
  } catch {
    /* le journal ne doit jamais faire échouer la requête */
  }
}
