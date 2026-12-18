import { decodeJwtClaims, mapAuthoritiesToUserType, splitUsername, type AuthSession } from '@/lib/auth-mapper'
import type { SsoTokens } from './yowauth-sso'

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** Rôles portés par le jeton (`authorities` ou `roles`) ou, à défaut, par le profil du Kernel. */
function authoritiesOf(claims: Record<string, any>, profile: Record<string, any>): string[] {
  for (const source of [claims.authorities, claims.roles, profile.authorities, profile.roles]) {
    if (Array.isArray(source) && source.length) {
      return source.map((a) => (typeof a === 'string' ? a : String(a?.code ?? a?.name ?? a)))
    }
  }
  return []
}

/**
 * Session de l'interface à partir de ce que rend l'échange du code (jetons + espace/organisation choisis sur One ID) et du
 * profil Kernel (affichage seulement : sans réponse du Kernel, la session s'ouvre avec ce que porte le jeton).
 * Les identifiants métier (client / livreur) viennent du Core, jamais de l'identifiant Kernel : `finalizeSession` les ajoute.
 */
export function sessionFromSso(tokens: SsoTokens, profile: Record<string, any> | null | undefined): AuthSession {
  const me = profile ?? {}
  const claims = decodeJwtClaims(tokens.accessToken)
  const authorities = authoritiesOf(claims, me)
  const named = splitUsername(me.username ?? me.fullName)
  const firstName = text(me.firstName) || named.firstName
  const lastName = text(me.lastName) || named.lastName
  return {
    token: tokens.accessToken,
    refreshToken: tokens.refreshToken ?? undefined,
    via: 'sso',
    expiresInSeconds: tokens.expiresIn || undefined,
    id: tokens.userId || text(claims.sub),
    firstName,
    lastName,
    email: text(me.email) || text(claims.email),
    phone: text(me.phoneNumber) || text(me.phone),
    userType: mapAuthoritiesToUserType(authorities),
    isActive: String(me.status ?? 'ACTIVE').toUpperCase() !== 'DISABLED',
    // Le Core résout l'espace d'après le claim `tid` du jeton.
    tenantId: text(claims.tid) || tokens.tenantId,
    organizationId: tokens.organizationId ?? undefined,
    agencyId: tokens.agencyId ?? undefined,
    authorities,
    clientId: undefined,
    deliveryPersonId: undefined,
  }
}
