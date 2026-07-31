import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const refreshToken = String(body?.refreshToken || '').trim()

    if (!refreshToken) {
      return NextResponse.json({ message: 'refreshToken requis.' }, { status: 400 })
    }

    const result = await gatewayAuthPost('/refresh', { refreshToken })

    if (!result.ok) {
      return NextResponse.json(
        {
          message: result.message || 'Session expirée. Veuillez vous reconnecter.',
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
      { message: err?.message || 'Erreur lors du rafraîchissement du token.' },
      { status: 500 }
    )
  }
}
