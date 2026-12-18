import { getServerTranslator } from '@/lib/i18n/server'
import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'

/**
 * Mot de passe oublié, étapes 1 et 2 sur 3 (voir aussi /reset-password) :
 *   1. POST /api/v1/auth/forgot-password {principal} → selectionToken + contexts[]
 *   2. POST /api/v1/auth/password-reset/issue {selectionToken, contextId} → envoie l'email
 *
 * Un seul compte correspondant → l'étape 2 est enchaînée ici.
 * Plusieurs comptes (espaces) → on renvoie la liste pour que l'utilisateur choisisse
 * (route /password-reset-issue). Aucun compte → réponse neutre (anti-énumération).
 */
const SENT = { sent: true }

export async function POST(request: NextRequest) {
  const t = await getServerTranslator()
  try {
    const body = await request.json()
    const principal = String(body?.principal || body?.email || '').trim()
    if (!principal) {
      return NextResponse.json({ message: t('api.auth.forgot_password.route.adresse_email_requise') }, { status: 400 })
    }

    const step1 = await gatewayAuthPost<any>('/forgot-password', { principal })
    if (step1.status === 429) {
      return NextResponse.json(
        { message: t('api.auth.forgot_password.route.trop_de_demandes_reessayez_dans') },
        { status: 429 },
      )
    }
    if (step1.status >= 500) {
      return NextResponse.json(
        { message: step1.message || t('api.auth.forgot_password.route.service_indisponible_reessayez_plus_tard') },
        { status: 502 },
      )
    }

    const selectionToken = step1.ok ? String(step1.data?.selectionToken || '') : ''
    const contexts: any[] = Array.isArray(step1.data?.contexts) ? step1.data.contexts : []
    if (!selectionToken || contexts.length === 0) return NextResponse.json(SENT)

    if (contexts.length > 1) {
      return NextResponse.json({
        needsContextSelection: true,
        selectionToken,
        contexts: contexts
          .filter((c) => c?.contextId)
          .map((c) => ({
            contextId: String(c.contextId),
            label: String(c.username || c.email || `Espace ${String(c.tenantId || '').slice(0, 8)}…`),
          })),
      })
    }

    const step2 = await gatewayAuthPost('/password-reset/issue', {
      selectionToken,
      contextId: String(contexts[0].contextId),
    })
    if (step2.status === 429) {
      return NextResponse.json(
        { message: t('api.auth.forgot_password.route.trop_de_demandes_reessayez_dans') },
        { status: 429 },
      )
    }
    if (step2.status >= 500) {
      return NextResponse.json(
        { message: step2.message || t('api.auth.forgot_password.route.impossible_d_envoyer_l_email') },
        { status: 502 },
      )
    }
    return NextResponse.json(SENT)
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/forgot-password]', err)
    return NextResponse.json({ message: t('api.auth.forgot_password.route.erreur_lors_de_la_demande') }, { status: 500 })
  }
}
