import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'
import { mapDiscoverContexts } from '@/lib/auth-mapper'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const principal = String(body?.principal || body?.email || '').trim()
    const password = String(body?.password || '')

    if (!principal || !password) {
      return NextResponse.json(
        { message: 'Email et mot de passe requis.' },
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
          message: result.message || 'Identifiants incorrects.',
          errorCode: result.errorCode,
        },
        { status: result.status || 401 }
      )
    }

    const mapped = mapDiscoverContexts(result.data)
    if (!mapped.selectionToken) {
      return NextResponse.json(
        { message: 'Réponse auth invalide (selectionToken manquant).' },
        { status: 502 }
      )
    }
    if (mapped.contexts.length === 0) {
      return NextResponse.json(
        { message: 'Aucun contexte de connexion disponible pour ce compte.' },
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
      { message: err?.message || 'Erreur lors de la découverte des contextes.' },
      { status: 500 }
    )
  }
}
