import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost, GatewayConfigError } from '@/lib/server/tnt-gateway'
import { mapSessionFromSelect } from '@/lib/auth-mapper'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const selectionToken = String(body?.selectionToken || '').trim()
    const contextId = String(body?.contextId || '').trim()
    const organizationId = body?.organizationId
      ? String(body.organizationId).trim()
      : undefined

    if (!selectionToken || !contextId) {
      return NextResponse.json(
        { message: 'selectionToken et contextId sont requis.' },
        { status: 400 }
      )
    }

    const payload: Record<string, string> = { selectionToken, contextId }
    if (organizationId) payload.organizationId = organizationId

    const result = await gatewayAuthPost('/select-context', payload)

    if (!result.ok) {
      return NextResponse.json(
        {
          message: result.message || 'Impossible de sélectionner ce contexte.',
          errorCode: result.errorCode,
        },
        { status: result.status || 401 }
      )
    }

    const session = mapSessionFromSelect(result.data)
    if (!session.token) {
      return NextResponse.json(
        { message: 'Réponse auth invalide (accessToken manquant).' },
        { status: 502 }
      )
    }

    return NextResponse.json(session)
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/select-context]', err)
    return NextResponse.json(
      { message: err?.message || 'Erreur lors de la sélection du contexte.' },
      { status: 500 }
    )
  }
}
