import { getServerTranslator } from '@/lib/i18n/server'
import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'
import { mapDiscoverContexts } from '@/lib/auth-mapper'

export async function POST(request: NextRequest) {
  const t = await getServerTranslator()
  try {
    const body = await request.json()
    const principal = String(body?.principal || body?.email || '').trim()
    const password = String(body?.password || '')

    if (!principal || !password) {
      return NextResponse.json(
        { message: t('api.auth.discover_contexts.route.email_et_mot_de_passe') },
        { status: 400 }
      )
    }

    const result = await gatewayAuthPost('/discover-contexts', {
      principal,
      password,
    })

    if (!result.ok) {
      return NextResponse.json(
        {
          message: result.message || t('api.auth.discover_contexts.route.identifiants_incorrects'),
          errorCode: result.errorCode,
        },
        { status: result.status || 401 }
      )
    }

    const mapped = mapDiscoverContexts(result.data)
    if (!mapped.selectionToken) {
      return NextResponse.json(
        { message: t('api.auth.discover_contexts.route.reponse_auth_invalide_selectiontoken_manquant') },
        { status: 502 }
      )
    }
    if (mapped.contexts.length === 0) {
      return NextResponse.json(
        { message: t('api.auth.discover_contexts.route.aucun_contexte_de_connexion_disponible') },
        { status: 403 }
      )
    }

    return NextResponse.json(mapped)
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/discover-contexts]', err)
    return NextResponse.json(
      { message: err?.message || t('api.auth.discover_contexts.route.erreur_lors_de_la_decouverte') },
      { status: 500 }
    )
  }
}
