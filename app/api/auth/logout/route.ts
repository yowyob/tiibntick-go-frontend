import { NextRequest, NextResponse } from 'next/server'
import { gatewayAuthPost } from '@/lib/server/tnt-gateway'
import { ssoConfig } from '@/lib/server/sso/config'
import { kernelLogout } from '@/lib/server/sso/kernel'
import { logoutUrl } from '@/lib/server/sso/yowauth-sso'

/**
 * Révoque la session côté Kernel. Meilleur effort : on répond toujours 200 pour ne jamais bloquer la sortie locale.
 *   - session ouverte par SSO : révocation directe auprès du Kernel avec l'application cliente de ce front ;
 *   - sinon : par la passerelle Core (`POST /api/v1/auth/logout`).
 * Avec le SSO configuré, la réponse donne aussi l'adresse de Yowyob One ID où fermer sa session : sans cela, le clic suivant
 * sur « Connexion » reconnecterait la personne en silence.
 */
export async function POST(request: NextRequest) {
  const authorization = request.headers.get('authorization')
  const body = await request.json().catch(() => ({}))
  const sso = ssoConfig()
  let revoked = false
  try {
    const refreshToken: string | undefined = body?.refreshToken || undefined
    if (body?.via === 'sso' && sso) {
      const token = (authorization || '').replace(/^Bearer\s+/i, '')
      revoked = token ? (await kernelLogout(sso, token, refreshToken)).ok : false
    } else {
      revoked = (await gatewayAuthPost('/logout', refreshToken ? { refreshToken } : {}, authorization)).ok
    }
  } catch {
    /* la déconnexion locale prime */
  }
  // Le portail est fermé même si la session locale n'était pas SSO : il a pu être ouvert par une autre application.
  let redirect: string | undefined
  if (sso) redirect = logoutUrl(sso, new URL('/', new URL(sso.redirectUri).origin).toString())
  return NextResponse.json({ revoked, redirect })
}
