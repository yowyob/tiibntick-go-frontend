import { NextRequest, NextResponse } from 'next/server'
import { decodeJwtClaims } from '@/lib/auth-mapper'
import { finalizeSession } from '@/lib/server/profile'
import { GatewayConfigError } from '@/lib/server/tnt-gateway'
import { ssoConfig } from '@/lib/server/sso/config'
import { kernelProfile } from '@/lib/server/sso/kernel'
import { sessionFromSso } from '@/lib/server/sso/session'
import { listWorkContexts, SsoError, switchWorkContext } from '@/lib/server/sso/yowauth-sso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Les organisations et agences de la personne (GET), et le passage de l'une à l'autre sans mot de passe (POST
 * { tenantId, organizationId, agencyId }). Le jeton de la personne vient de l'en-tête Authorization : la réponse au
 * changement a la forme d'une connexion (nouveaux jetons et profils), le navigateur remplace sa session.
 */
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

const bearer = (req: NextRequest) => (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()

function failure(err: unknown) {
  if (err instanceof SsoError) return json({ error: err.code, message: err.message }, err.status === 401 || err.status === 403 || err.status === 404 ? err.status : 502)
  if (err instanceof GatewayConfigError) return json({ error: 'core_config', message: err.message }, 503)
  console.error('[sso/contexts]', err instanceof Error ? err.message : err)
  return json({ error: 'echec' }, 502)
}

export async function GET(req: NextRequest) {
  const config = ssoConfig()
  if (!config) return json({ error: 'sso_indisponible' }, 503)
  const token = bearer(req)
  if (!token) return json({ error: 'sans_session' }, 401)
  try {
    return json({ contexts: await listWorkContexts(config, token) })
  } catch (err) {
    // Kernel antérieur au changement de contexte : il reste le choix par le portail.
    if (err instanceof SsoError && err.status === 404) return json({ contexts: [], unsupported: true })
    return failure(err)
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const id = (v: unknown): string | null => (typeof v === 'string' && UUID.test(v) ? v : null)

export async function POST(req: NextRequest) {
  const config = ssoConfig()
  if (!config) return json({ error: 'sso_indisponible' }, 503)
  const token = bearer(req)
  if (!token) return json({ error: 'sans_session' }, 401)
  const body = await req.json().catch(() => null)
  const tenantId = id(body?.tenantId)
  if (!tenantId) return json({ error: 'demande_invalide' }, 400)
  const organizationId = id(body?.organizationId)

  try {
    const next = await switchWorkContext(config, token, { tenantId, organizationId, agencyId: id(body?.agencyId) })
    if (next.mfaRequired) {
      const q = new URLSearchParams({ prompt: 'select_account' })
      if (organizationId) q.set('organization_id', organizationId)
      return json({ next: `/api/auth/sso/start?${q}` })
    }
    const userId = String(decodeJwtClaims(next.accessToken).sub ?? '')
    const me = await kernelProfile(config, next.accessToken, next.tenantId)
    const session = sessionFromSso({ ...next, userId }, me.ok && me.data && typeof me.data === 'object' ? (me.data as Record<string, any>) : null)
    // Les profils métier (client, livreur) sont propres à l'espace : on les relit, sans en créer.
    return json(await finalizeSession(session, {}))
  } catch (err) {
    return failure(err)
  }
}
