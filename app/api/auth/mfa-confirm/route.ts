import { getServerTranslator } from '@/lib/i18n/server'
import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'
import { mapSessionFromSelect } from '@/lib/auth-mapper'
import { creationLanguage } from '@/lib/i18n/request'
import { finalizeSession, type ProfileRole } from '@/lib/server/profile'

/**
 * Étape MFA du login : POST /api/v1/auth/login/mfa/confirm { mfaToken, code }.
 * Renvoie la session complète (même forme que /api/auth/login) une fois le code validé.
 * `role` + `createProfile` : intention d'inscription (création du profil métier après MFA).
 */
export async function POST(request: NextRequest) {
  const t = await getServerTranslator()
  try {
    const body = await request.json()
    const mfaToken = String(body?.mfaToken || '').trim()
    const code = String(body?.code || '').replace(/\s+/g, '')
    const role: ProfileRole | undefined =
      body?.role === 'freelancer' ? 'freelancer' : body?.role === 'client' ? 'client' : undefined
    const createProfile = body?.createProfile === true

    if (!mfaToken || !code) {
      return NextResponse.json({ message: t('api.auth.mfa_confirm.route.code_de_verification_requis') }, { status: 400 })
    }

    const result = await gatewayAuthPost('/login/mfa/confirm', { mfaToken, code })
    if (!result.ok) {
      return NextResponse.json(
        {
          message: result.message || t('api.auth.mfa_confirm.route.code_invalide_ou_expire'),
          errorCode: result.errorCode,
        },
        { status: result.status || 401 }
      )
    }

    const session = mapSessionFromSelect(result.data)
    if (!session.token) {
      return NextResponse.json(
        { message: t('api.auth.login.route.reponse_auth_invalide_accesstoken_manquant') },
        { status: 502 }
      )
    }

    const finalized = await finalizeSession(session, { role, createProfile, preferredLanguage: creationLanguage(request, body?.preferredLanguage) })
    return NextResponse.json({ needsContextSelection: false, ...finalized })
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/mfa-confirm]', err)
    return NextResponse.json(
      { message: err?.message || t('api.auth.mfa_confirm.route.erreur_lors_de_la_validation') },
      { status: 500 }
    )
  }
}
