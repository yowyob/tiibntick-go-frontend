import { NextRequest, NextResponse } from 'next/server'
import {
  gatewayAuthPost,
  GatewayConfigError,
  getSignupOrganizationCode,
} from '@/lib/server/tnt-gateway'
import { mapDiscoverSignUpContexts } from '@/lib/auth-mapper'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const organizationCode = String(
      body?.organizationCode || getSignupOrganizationCode() || ''
    ).trim()

    if (!organizationCode) {
      return NextResponse.json(
        {
          message:
            'organizationCode manquant. Configurez TNT_SIGNUP_ORGANIZATION_CODE côté serveur.',
        },
        { status: 503 }
      )
    }

    const result = await gatewayAuthPost('/discover-sign-up-contexts', {
      organizationCode,
    })

    if (!result.ok) {
      return NextResponse.json(
        {
          message: result.message || 'Impossible de découvrir les contextes d’inscription.',
          errorCode: result.errorCode,
        },
        { status: result.status || 502 }
      )
    }

    const mapped = mapDiscoverSignUpContexts(result.data)
    if (!mapped.selectionToken || mapped.contexts.length === 0) {
      return NextResponse.json(
        {
          message:
            'Aucun contexte d’inscription disponible pour cette organisation. Vérifiez TNT_SIGNUP_ORGANIZATION_CODE.',
        },
        { status: 403 }
      )
    }

    return NextResponse.json(mapped)
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/discover-sign-up-contexts]', err)
    return NextResponse.json(
      { message: err?.message || 'Erreur découverte contextes inscription.' },
      { status: 500 }
    )
  }
}
