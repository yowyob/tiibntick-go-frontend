import { getServerTranslator } from '@/lib/i18n/server'
import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'
import { parseSelectOutcome } from '@/lib/auth-mapper'
import { creationLanguage } from '@/lib/i18n/request'
import { finalizeSession, type ProfileRole } from '@/lib/server/profile'

export async function POST(request: NextRequest) {
  const t = await getServerTranslator()
  try {
    const body = await request.json()
    const selectionToken = String(body?.selectionToken || '').trim()
    const contextId = String(body?.contextId || '').trim()
    const organizationId = body?.organizationId
      ? String(body.organizationId).trim()
      : undefined

    if (!selectionToken || !contextId) {
      return NextResponse.json(
        { message: t('api.auth.select_context.route.selection_token_and_context_required') },
        { status: 400 }
      )
    }

    // Intention d'inscription (optionnelle) : créer le profil métier après la connexion.
    const role: ProfileRole | undefined =
      body?.role === 'freelancer' ? 'freelancer' : body?.role === 'client' ? 'client' : undefined
    const createProfile = body?.createProfile === true

    const payload: Record<string, string> = { selectionToken, contextId }
    if (organizationId) payload.organizationId = organizationId

    const result = await gatewayAuthPost('/select-context', payload)

    if (!result.ok) {
      return NextResponse.json(
        {
          message: result.message || t('api.auth.select_context.route.impossible_de_selectionner_ce_contexte'),
          errorCode: result.errorCode,
        },
        { status: result.status || 401 }
      )
    }

    const outcome = parseSelectOutcome(result.data)
    if ('mfa' in outcome) {
      return NextResponse.json(outcome.mfa)
    }
    if (!outcome.session.token) {
      return NextResponse.json(
        { message: t('api.auth.login.route.reponse_auth_invalide_accesstoken_manquant') },
        { status: 502 }
      )
    }

    return NextResponse.json(await finalizeSession(outcome.session, { role, createProfile, preferredLanguage: creationLanguage(request, body?.preferredLanguage) }))
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/select-context]', err)
    return NextResponse.json(
      { message: err?.message || t('api.auth.select_context.route.erreur_lors_de_la_selection') },
      { status: 500 }
    )
  }
}
