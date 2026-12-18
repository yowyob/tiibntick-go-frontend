import { NextResponse } from 'next/server'
import { ssoConfig } from '@/lib/server/sso/config'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Dit à l'interface si la connexion unifiée est configurée (sinon elle garde son formulaire). Aucune valeur secrète. */
export function GET() {
  return NextResponse.json({ enabled: ssoConfig() !== null }, { headers: { 'Cache-Control': 'no-store' } })
}
