import { getServerTranslator } from '@/lib/i18n/server'
import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'
import { mapDiscoverContexts, parseSelectOutcome } from '@/lib/auth-mapper'
import { finalizeSession } from '@/lib/server/profile'

/**
 * Convenience login:
 * 1) discover-contexts
 * 2) if exactly one context → select-context automatically
 * 3) if several → return { needsContextSelection: true, ... }
 */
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

    const discovered = await gatewayAuthPost('/discover-contexts', {
      principal,
      password,
    })

    if (!discovered.ok) {
      return NextResponse.json(
        {
          message: discovered.message || t('api.auth.discover_contexts.route.identifiants_incorrects'),
          errorCode: discovered.errorCode,
        },
        { status: discovered.status || 401 }
      )
    }

    const mapped = mapDiscoverContexts(discovered.data)
    if (!mapped.selectionToken || mapped.contexts.length === 0) {
      return NextResponse.json(
        { message: t('api.auth.discover_contexts.route.aucun_contexte_de_connexion_disponible') },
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
          message: selected.message || t('api.auth.login.route.impossible_de_finaliser_la_connexion'),
          errorCode: selected.errorCode,
        },
        { status: selected.status || 401 }
      )
    }

    const outcome = parseSelectOutcome(selected.data)
    if ('mfa' in outcome) {
      // Le compte exige la double authentification : l'UI affiche l'écran de saisie du code.
      return NextResponse.json(outcome.mfa)
    }
    if (!outcome.session.token) {
      return NextResponse.json(
        { message: t('api.auth.login.route.reponse_auth_invalide_accesstoken_manquant') },
        { status: 502 }
      )
    }

    const finalized = await finalizeSession(outcome.session)
    return NextResponse.json({ needsContextSelection: false, ...finalized })
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/login]', err)
    return NextResponse.json(
      { message: err?.message || t('api.auth.login.route.une_erreur_s_est_produite') },
      { status: 500 }
    )
  }
}
