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
 * Forward a browser request to TiiBnTick Core (server-side), preserving
 * Authorization / X-Tenant-Id and multipart boundaries.
 */
export async function proxyToCore(req: NextRequest, coreAbsolutePath: string): Promise<NextResponse> {
  const core = getCoreUrl()
  if (!core) {
    return NextResponse.json(
      { message: 'TNT_CORE_URL / NEXT_PUBLIC_API_URL manquant côté serveur.' },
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
    if (HOP_BY_HOP.has(lower)) return
    if (lower === 'cookie') return
    headers.set(key, value)
  })

  const method = req.method.toUpperCase()
  const hasBody = method !== 'GET' && method !== 'HEAD'

  let body: ArrayBuffer | undefined
  if (hasBody) {
    body = await req.arrayBuffer()
  }

  let upstream: Response
  try {
    upstream = await fetch(target.toString(), {
      method,
      headers,
      body: hasBody ? body : undefined,
      cache: 'no-store',
      redirect: 'manual',
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Connexion Core impossible'
    return NextResponse.json({ message: `Proxy Core: ${message}` }, { status: 502 })
  }

  const out = new Headers()
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase()
    if (HOP_BY_HOP.has(lower)) return
    // Avoid leaking upstream CORS; browser talks same-origin to Next.
    if (lower.startsWith('access-control-')) return
    out.set(key, value)
  })

  return new NextResponse(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: out,
  })
}
