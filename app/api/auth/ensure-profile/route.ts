import { NextRequest, NextResponse } from 'next/server'
import {
  coreBearerPost,
  GatewayConfigError,
  getDefaultServiceZoneIds,
} from '@/lib/server/tnt-gateway'

/**
 * Étape 6 seule : crée le profil métier Core à partir du JWT courant.
 * Utilisé quand le sign-up a créé le compte mais la sélection de contexte login
 * a été faite côté client séparément.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const role = body?.role === 'freelancer' ? 'freelancer' : 'client'
    const authHeader = request.headers.get('authorization') || ''
    const token = String(body?.accessToken || authHeader.replace(/^Bearer\s+/i, '')).trim()
    const tenantId = body?.tenantId ? String(body.tenantId) : undefined

    if (!token) {
      return NextResponse.json({ message: 'accessToken requis.' }, { status: 401 })
    }

    const headers: Record<string, string> = {}
    if (tenantId) headers['X-Tenant-Id'] = tenantId

    if (role === 'client') {
      const res = await coreBearerPost<any>('/api/v1/clients', {}, token, headers)
      if (!res.ok && res.status !== 409 && res.status !== 400) {
        return NextResponse.json(
          { message: res.message || 'Échec création profil client.' },
          { status: res.status || 502 }
        )
      }
      const p = res.data || {}
      return NextResponse.json({
        clientId: p.id ? String(p.id) : p.actorId ? String(p.actorId) : undefined,
        actorId: p.actorId ? String(p.actorId) : undefined,
        tenantId: p.tenantId ? String(p.tenantId) : tenantId,
      })
    }

    const res = await coreBearerPost<any>(
      '/api/v1/freelancers',
      { serviceZoneIds: getDefaultServiceZoneIds(), availabilitySlots: [] },
      token,
      headers
    )
    if (!res.ok && res.status !== 409 && res.status !== 400) {
      return NextResponse.json(
        { message: res.message || 'Échec création profil livreur.' },
        { status: res.status || 502 }
      )
    }
    const p = res.data || {}
    return NextResponse.json({
      deliveryPersonId: p.actorId ? String(p.actorId) : p.id ? String(p.id) : undefined,
      actorId: p.actorId ? String(p.actorId) : undefined,
      tenantId: p.tenantId ? String(p.tenantId) : tenantId,
    })
  } catch (err: any) {
    if (err instanceof GatewayConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 })
    }
    console.error('[auth/ensure-profile]', err)
    return NextResponse.json(
      { message: err?.message || 'Erreur création profil métier.' },
      { status: 500 }
    )
  }
}
