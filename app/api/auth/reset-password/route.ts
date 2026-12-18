import { getServerTranslator } from '@/lib/i18n/server'
import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'

/** POST /api/v1/auth/reset-password { resetToken, newPassword } */
export async function POST(request: NextRequest) {
  const t = await getServerTranslator()
  try {
    const body = await request.json()
    const resetToken = String(body?.resetToken || body?.token || '').trim()
    const newPassword = String(body?.newPassword || body?.password || '')
    if (!resetToken || !newPassword) {
      return NextResponse.json(
        { message: t('api.auth.reset_password.route.jeton_de_reinitialisation_et_nouveau') },
        { status: 400 }
      )
    }

    const result = await gatewayAuthPost('/reset-password', { resetToken, newPassword })
    if (!result.ok) {
      return NextResponse.json(
        {
          message: result.message || t('api.auth.reset_password.route.lien_invalide_ou_expire'),
          errorCode: result.errorCode,
        },
        { status: result.status || 400 }
      )
    }
    return NextResponse.json({ reset: true })
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/reset-password]', err)
    return NextResponse.json({ message: t('api.auth.reset_password.route.erreur_lors_de_la_reinitialisation') }, { status: 500 })
  }
}
