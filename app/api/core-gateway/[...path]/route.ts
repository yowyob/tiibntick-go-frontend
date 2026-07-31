import { NextRequest } from 'next/server'
import { proxyToCore } from '@/lib/server/core-proxy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteCtx = { params: Promise<{ path: string[] }> }

/**
 * Same-origin gateway: browser → /api/core-gateway/<core-path> → TNT_CORE_URL/<core-path>
 *
 * Example: /api/core-gateway/api/v1/incidents → https://tiibntick-core…/api/v1/incidents
 * Auth BFF (/api/auth/*) stays on Next and is not routed here.
 */
async function handle(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params
  if (!path?.length) {
    return Response.json({ message: 'Chemin Core manquant' }, { status: 400 })
  }
  return proxyToCore(req, `/${path.join('/')}`)
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const PATCH = handle
export const DELETE = handle
export const HEAD = handle
export const OPTIONS = handle
