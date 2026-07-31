import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'
import { mapDiscoverContexts, mapSessionFromSelect } from '@/lib/auth-mapper'

/**
 * Convenience login:
 * 1) discover-contexts
 * 2) if exactly one context → select-context automatically
 * 3) if several → return { needsContextSelection: true, ... }
 */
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

    const discovered = await gatewayAuthPost('/discover-contexts', {
      principal,
      password,
    })

    if (!discovered.ok) {
      return NextResponse.json(
        {
          message: discovered.message || 'Identifiants incorrects.',
          errorCode: discovered.errorCode,
        },
        { status: discovered.status || 401 }
      )
    }

    const mapped = mapDiscoverContexts(discovered.data)
    if (!mapped.selectionToken || mapped.contexts.length === 0) {
      return NextResponse.json(
        { message: 'Aucun contexte de connexion disponible pour ce compte.' },
        { status: 403 }
      )
    }

    if (mapped.contexts.length > 1) {
      return NextResponse.json({
        needsContextSelection: true,
        selectionToken: mapped.selectionToken,
        expiresInSeconds: mapped.expiresInSeconds,
        contexts: mapped.contexts,
      })
    }

    const only = mapped.contexts[0]
    const selected = await gatewayAuthPost('/select-context', {
      selectionToken: mapped.selectionToken,
      contextId: only.contextId,
    })

    if (!selected.ok) {
      return NextResponse.json(
        {
          message: selected.message || 'Impossible de finaliser la connexion.',
          errorCode: selected.errorCode,
        },
        { status: selected.status || 401 }
      )
    }

    const session = mapSessionFromSelect(selected.data)
    if (!session.token) {
      return NextResponse.json(
        { message: 'Réponse auth invalide (accessToken manquant).' },
        { status: 502 }
      )
    }

    return NextResponse.json({
      needsContextSelection: false,
      session,
    })
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/login]', err)
    return NextResponse.json(
      { message: err?.message || "Une erreur s'est produite lors de la connexion." },
      { status: 500 }
    )
  }
}
