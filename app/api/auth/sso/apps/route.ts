import { NextRequest, NextResponse } from 'next/server'
import { appLinks } from '@/lib/server/sso/apps'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Le lanceur d'applications. Il ne renvoie que des adresses publiques : l'organisation et l'agence viennent de la
 * session du navigateur et ne sont que des souhaits que le Kernel vérifie à l'arrivée.
 */
export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const uuid = (v: string | null) => (v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : undefined)
  const apps = appLinks({
    organizationId: uuid(q.get('organization_id')),
    agencyId: uuid(q.get('agency_id')),
    admin: q.get('admin') === '1',
    ssoSession: q.get('sso') === '1',
  })
  return NextResponse.json({ apps }, { headers: { 'Cache-Control': 'no-store' } })
}
