import { getServerTranslator } from '@/lib/i18n/server'
import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'

/** POST /api/v1/auth/password-reset/issue {selectionToken, contextId} — envoie l'email de réinitialisation. */
export async function POST(request: NextRequest) {
  const t = await getServerTranslator()
  try {
    const body = await request.json()
    const selectionToken = String(body?.selectionToken || '').trim()
    const contextId = String(body?.contextId || '').trim()
    if (!selectionToken || !contextId) {
      return NextResponse.json({ message: t('api.auth.password_reset_issue.route.compte_a_reinitialiser_non_precise') }, { status: 400 })
    }

    const result = await gatewayAuthPost('/password-reset/issue', { selectionToken, contextId })
    if (!result.ok) {
      return NextResponse.json(
        { message: result.message || t('api.auth.password_reset_issue.route.demande_expiree_recommencez'), errorCode: result.errorCode },
        { status: result.status || 400 },
      )
    }
    return NextResponse.json({ sent: true })
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/password-reset-issue]', err)
    return NextResponse.json({ message: t('api.auth.forgot_password.route.erreur_lors_de_la_demande') }, { status: 500 })
  }
}
