import { getServerTranslator } from '@/lib/i18n/server'
import { NextRequest, NextResponse } from 'next/server'
import { GatewayConfigError } from '@/lib/server/tnt-gateway'
import { createMyProfile, fetchMyProfile } from '@/lib/server/profile'
import { creationLanguage } from '@/lib/i18n/request'

/**
 * Crée (ou retrouve) le profil métier Core à partir du JWT courant.
 * - 409 « déjà existant » → on renvoie le profil existant (via /me).
 * - Toute autre erreur (400 validation incluse) est remontée : on ne la masque plus.
 * `GET`-like : { role, accessToken, createIfMissing:false } ne fait que lire.
 */
export async function POST(request: NextRequest) {
  const t = await getServerTranslator()
  try {
    const body = await request.json()
    const role = body?.role === 'freelancer' ? 'freelancer' : 'client'
    const authHeader = request.headers.get('authorization') || ''
    const token = String(body?.accessToken || authHeader.replace(/^Bearer\s+/i, '')).trim()
    const createIfMissing = body?.createIfMissing !== false

    if (!token) {
      return NextResponse.json({ message: 'accessToken requis.' }, { status: 401 })
    }

    const profile = createIfMissing
      ? await createMyProfile(role, token, creationLanguage(request, body?.preferredLanguage))
      : await fetchMyProfile(token, role)

    if (!profile) {
      return NextResponse.json({ message: t('api.auth.ensure_profile.route.aucun_profil_trouve') }, { status: 404 })
    }

    return NextResponse.json({
      role: profile.role,
      clientId: profile.clientId,
      deliveryPersonId: profile.deliveryPersonId,
      actorId: profile.actorId,
      tenantId: profile.tenantId,
    })
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/ensure-profile]', err)
    return NextResponse.json(
      { message: err?.message || t('api.auth.ensure_profile.route.erreur_creation_profil_metier') },
      { status: 502 }
    )
  }
}
