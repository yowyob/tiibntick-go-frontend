import { NextRequest, NextResponse } from 'next/server'
import { encodePending, PENDING_COOKIE, pendingCookieOptions, safeNext, ssoConfig } from '@/lib/server/sso/config'
import { startLogin } from '@/lib/server/sso/yowauth-sso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Départ vers Yowyob One ID (boutons « Connexion » et « Créer un compte », de simples liens `<a>`).
 *   ?prompt=create    ouvre directement la création de compte
 *   ?prompt=login     redemande la connexion même si One ID a encore une session
 *   ?prompt=select_account   montre le choix de l'organisation et de l'agence
 *   ?organization_id=&agency_id=   organisation et agence visées (lanceur d'une autre application) : de simples souhaits,
 *                                  le Kernel décide
 *   ?role=client|freelancer   rôle voulu à l'inscription : le profil métier est créé au retour
 *   ?next=/chemin     page où revenir (chemin de cette application)
 */
export function GET(req: NextRequest) {
  const config = ssoConfig()
  if (!config) {
    // Redirection RELATIVE : derrière un proxy, l'URL de la requête peut porter l'adresse interne du conteneur.
    return new NextResponse(null, { status: 302, headers: { Location: '/login?erreur=sso-indisponible' } })
  }
  const q = req.nextUrl.searchParams
  const asked = q.get('prompt')
  const prompt = asked === 'create' || asked === 'login' || asked === 'select_account' ? asked : undefined
  const roleParam = q.get('role')
  const role = roleParam === 'client' ? 'client' : roleParam === 'freelancer' || roleParam === 'livreur' ? 'freelancer' : undefined

  const { url, pending } = startLogin(config, { prompt, organizationId: uuid(q.get('organization_id')), agencyId: uuid(q.get('agency_id')) })
  const res = NextResponse.redirect(url)
  res.cookies.set(PENDING_COOKIE, encodePending({ ...pending, role, next: safeNext(q.get('next')) }), pendingCookieOptions(config))
  res.headers.set('Cache-Control', 'no-store')
  return res
}

function uuid(value: string | null): string | undefined {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : undefined
}
