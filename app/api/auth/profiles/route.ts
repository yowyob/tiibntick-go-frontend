import { getServerTranslator } from '@/lib/i18n/server'
import { NextRequest, NextResponse } from 'next/server'
import { GatewayConfigError } from '@/lib/server/tnt-gateway'
import { fetchProfiles } from '@/lib/server/profile'

/**
 * Relit les profils métier (livreur / client) du compte courant depuis le Core (`/me`),
 * avec leurs statistiques réelles (note, ancienneté). Le JWT vient de l'en-tête Authorization.
 */
export async function GET(request: NextRequest) {
  const t = await getServerTranslator()
  try {
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
    if (!token) return NextResponse.json({ message: t('api.auth.profiles.route.authentification_requise') }, { status: 401 })
    const profiles = await fetchProfiles(token)
    return NextResponse.json({ profiles })
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    return NextResponse.json({ message: err?.message || t('api.auth.profiles.route.lecture_des_profils_impossible') }, { status: 502 })
  }
}
