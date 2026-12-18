import { getServerTranslator } from '@/lib/i18n/server'
import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'
import { ssoConfig } from '@/lib/server/sso/config'
import { kernelRefresh } from '@/lib/server/sso/kernel'

export async function POST(request: NextRequest) {
  const t = await getServerTranslator()
  try {
    const body = await request.json()
    const refreshToken = String(body?.refreshToken || '').trim()

    if (!refreshToken) {
      return NextResponse.json({ message: 'refreshToken requis.' }, { status: 400 })
    }

    // Un jeton obtenu par SSO appartient à l'application cliente Kernel de ce front : elle seule peut le faire tourner.
    const viaSso = body?.via === 'sso'
    const sso = viaSso ? ssoConfig() : null
    if (viaSso && !sso) {
      return NextResponse.json({ message: 'SSO non configuré : session non renouvelable.' }, { status: 503 })
    }
    const result = sso ? await kernelRefresh(sso, refreshToken) : await gatewayAuthPost('/refresh', { refreshToken })

    if (!result.ok) {
      return NextResponse.json(
        {
          message: result.message || t('api.auth.refresh.route.session_expiree_veuillez_vous_reconnecter'),
          errorCode: result.errorCode,
        },
        { status: result.status || 401 }
      )
    }

    const data: any = result.data || {}
    return NextResponse.json({
      accessToken: data.accessToken || data.token,
      refreshToken: data.refreshToken || refreshToken,
      tokenType: data.tokenType || 'Bearer',
      expiresInSeconds: data.accessExpiresInSeconds ?? data.expiresInSeconds,
      refreshExpiresInSeconds: data.refreshExpiresInSeconds,
      refreshExpiresAt: data.refreshExpiresAt,
    })
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/refresh]', err)
    return NextResponse.json(
      { message: err?.message || t('api.auth.refresh.route.erreur_lors_du_rafraichissement_du') },
      { status: 500 }
    )
  }
}
