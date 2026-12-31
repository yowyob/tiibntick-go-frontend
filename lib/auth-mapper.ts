/**
 * Mapping Kernel / Core → modèle UI TiiBnTick Go.
 * Kernel: principal=email, accessToken=token
 * Rôles: FREELANCER→LIVREUR, TNT_ADMIN→ADMIN, CLIENT→CLIENT
 */

import { translate } from '@/lib/i18n/global'

export type UiUserType = 'ADMIN' | 'MEDIATOR' | 'CLIENT' | 'LIVREUR'

/** Comptes d'équipe : pas de profil client/livreur, jamais redirigés vers un espace métier. */
export function isStaffUserType(userType: UiUserType | string | undefined | null): boolean {
  return userType === 'ADMIN' || userType === 'MEDIATOR'
}

/** Page d'accueil de chaque type de compte. */
export function homePathFor(userType: UiUserType | string | undefined | null): string {
  // Pas de console d'administration dans Go : /admin est redirigé vers la plateforme d'administration d'Entry (next.config.mjs).
  if (userType === 'ADMIN') return '/admin'
  if (userType === 'MEDIATOR') return '/mediator'
  if (userType === 'LIVREUR') return '/freelancer'
  return '/user'
}

export type LoginContextOption = {
  contextId: string
  tenantId?: string
  userId?: string
  actorId?: string
  label: string
  organizationId?: string
  organizationCode?: string
  organizationName?: string
  /** SHARED_SPACE | OWN_SPACE | … (fourni par le Kernel) */
  kind?: string
  organizations?: Array<{
    organizationId?: string
    organizationCode?: string
    displayName?: string
    shortName?: string
    longName?: string
  }>
}

export type AuthSession = {
  token: string
  refreshToken?: string
  /**
   * Comment la session a été ouverte. `sso` : par Yowyob One ID (SSO) ; le jeton appartient alors à l'application
   * cliente Kernel de ce front, qui seule peut le rafraîchir ou le révoquer (voir lib/server/sso/kernel.ts).
   */
  via?: 'sso'
  sessionToken?: string
  expiresInSeconds?: number
  id: string
  lastName: string
  firstName: string
  email: string
  phone: string
  userType: UiUserType
  isActive: boolean
  tenantId?: string
  actorId?: string
  organizationId?: string
  /** Agence de la session choisie sur Yowyob (absente : toute l'organisation). */
  agencyId?: string
  authorities?: string[]
  clientId?: string
  deliveryPersonId?: string
  /** Profils TiiBnTick existants pour ce compte (un compte peut être client ET livreur). */
  profiles?: ProfileRole[]
  /** Statistiques réelles de chaque profil (note, nombre d'évaluations, ancienneté), lues dans le Core. */
  stats?: Partial<Record<ProfileRole, ProfileStats>>
}

export type ProfileStats = {
  /** Note moyenne ; non significative tant que `ratingCount` vaut 0. */
  ratingScore?: number
  ratingCount?: number
  /** Date de création du profil (ISO). */
  memberSince?: string
}

/** Statistiques du profil actuellement actif (client ou livreur) — jamais de valeur inventée. */
export function activeStats(user: Pick<AuthSession, 'userType' | 'stats'> | null | undefined): ProfileStats {
  if (!user?.stats) return {}
  return user.stats[user.userType === 'LIVREUR' ? 'freelancer' : 'client'] ?? {}
}

export type ProfileRole = 'client' | 'freelancer'

/** Défi MFA : renvoyé (HTTP 202) par select-context quand le compte a la double authentification. */
export type MfaChallenge = {
  needsMfa: true
  mfaToken: string
  channel?: string
  expiresInSeconds?: number
  /** Présent uniquement en dev côté Kernel. */
  codePreview?: string | null
}

/** Profil métier TiiBnTick résolu côté Core (/api/v1/{clients|freelancers}/me). */
export type ProfileInfo = {
  role: ProfileRole
  clientId?: string
  deliveryPersonId?: string
  actorId?: string
  tenantId?: string
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  stats?: ProfileStats
}

/** Décode les claims d'un JWT (sans vérifier la signature — le Core la vérifie). */
export function decodeJwtClaims(token: string): Record<string, any> {
  try {
    const part = token.split('.')[1]
    if (!part) return {}
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const json =
      typeof Buffer !== 'undefined'
        ? Buffer.from(padded, 'base64').toString('utf8')
        : decodeURIComponent(
            Array.from(atob(padded))
              .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
              .join(''),
          )
    return JSON.parse(json)
  } catch {
    return {}
  }
}

/** Réponse de select-context / mfa-confirm : soit un défi MFA, soit une session. */
export function parseSelectOutcome(
  data: any,
): { mfa: MfaChallenge } | { session: AuthSession } {
  if (data?.nextStep === 'CONFIRM_MFA' && data?.mfaToken) {
    return {
      mfa: {
        needsMfa: true,
        mfaToken: String(data.mfaToken),
        channel: data.channel ? String(data.channel) : undefined,
        expiresInSeconds: data.expiresInSeconds,
        codePreview: data.codePreview ?? null,
      },
    }
  }
  return { session: mapSessionFromSelect(data) }
}

/** Fusionne le profil métier dans la session (le profil gagne sur le rôle déduit des authorities, sauf ADMIN). */
export function applyProfile(session: AuthSession, profile: ProfileInfo): AuthSession {
  const userType: UiUserType =
    isStaffUserType(session.userType)
      ? session.userType
      : profile.role === 'freelancer'
        ? 'LIVREUR'
        : 'CLIENT'
  return {
    ...session,
    userType,
    firstName: profile.firstName || session.firstName,
    lastName: profile.lastName || session.lastName,
    email: session.email || profile.email || '',
    phone: session.phone || profile.phone || '',
    actorId: profile.actorId || session.actorId,
    stats: profile.stats ? { ...session.stats, [profile.role]: profile.stats } : session.stats,
    clientId: profile.role === 'client' ? profile.clientId || session.clientId : session.clientId,
    deliveryPersonId:
      profile.role === 'freelancer'
        ? profile.deliveryPersonId || session.deliveryPersonId
        : session.deliveryPersonId,
  }
}

/** Profils réellement présents dans la session (déduits des identifiants métier). */
export function sessionProfiles(session: Pick<AuthSession, 'clientId' | 'deliveryPersonId'>): ProfileRole[] {
  const out: ProfileRole[] = []
  if (session.deliveryPersonId) out.push('freelancer')
  if (session.clientId) out.push('client')
  return out
}

/** Active un profil déjà présent (sans appel réseau). Sans effet si ce profil n'existe pas ou pour un ADMIN. */
export function withActiveProfile(session: AuthSession, role: ProfileRole): AuthSession {
  const profiles = sessionProfiles(session)
  if (isStaffUserType(session.userType) || !profiles.includes(role)) return { ...session, profiles }
  return { ...session, profiles, userType: role === 'freelancer' ? 'LIVREUR' : 'CLIENT' }
}

/** Fusionne tous les profils trouvés ; `active` (sinon le premier) devient le profil courant. */
export function applyProfiles(
  session: AuthSession,
  list: ProfileInfo[],
  active?: ProfileRole,
): AuthSession {
  let next = session
  for (const p of list) next = applyProfile(next, p)
  const wanted = active && list.some((p) => p.role === active) ? active : list[0]?.role
  return wanted ? withActiveProfile(next, wanted) : { ...next, profiles: sessionProfiles(next) }
}

function normalizeRoleToken(value: string): string {
  return value.replace(/^ROLE_/i, '').toUpperCase()
}

/** Map Kernel / TntRole authorities → UI userType */
export function mapAuthoritiesToUserType(authorities: unknown): UiUserType {
  const list = Array.isArray(authorities)
    ? authorities.map((a) => normalizeRoleToken(String(a)))
    : []

  if (list.some((r) => r === 'TNT_ADMIN' || r === 'ADMIN')) return 'ADMIN'
  if (list.some((r) => r === 'MEDIATOR')) return 'MEDIATOR'
  if (list.some((r) => r === 'FREELANCER' || r === 'PERMANENT_DELIVERER' || r === 'LIVREUR')) {
    return 'LIVREUR'
  }
  if (list.some((r) => r === 'CLIENT')) return 'CLIENT'
  return 'CLIENT'
}

export function contextLabel(ctx: any): string {
  const orgs = Array.isArray(ctx?.organizations) ? ctx.organizations : []
  const org = orgs[0]
  const orgName =
    org?.displayName || org?.shortName || org?.longName || org?.organizationCode || org?.legalName
  if (orgName) return String(orgName)
  if (ctx?.label) return String(ctx.label)
  if (ctx?.tenantId) return `Espace ${String(ctx.tenantId).slice(0, 8)}…`
  return 'Contexte'
}

export function mapDiscoverContexts(data: any): {
  selectionToken: string
  expiresInSeconds?: number
  contexts: LoginContextOption[]
} {
  const selectionToken = String(data?.selectionToken || '')
  const contextsRaw = Array.isArray(data?.contexts) ? data.contexts : []
  const contexts: LoginContextOption[] = contextsRaw
    .filter((c: any) => c?.contextId)
    .map((c: any) => ({
      contextId: String(c.contextId),
      tenantId: c.tenantId ? String(c.tenantId) : undefined,
      userId: c.userId ? String(c.userId) : undefined,
      actorId: c.actorId ? String(c.actorId) : undefined,
      label: contextLabel(c),
      kind: c.kind ? String(c.kind) : undefined,
      organizationId: c.organizationId ? String(c.organizationId) : undefined,
      organizationCode: c.organizationCode ? String(c.organizationCode) : undefined,
      organizationName: c.organizationName ? String(c.organizationName) : undefined,
      organizations: Array.isArray(c.organizations) ? c.organizations : [],
    }))

  return {
    selectionToken,
    expiresInSeconds: data?.expiresInSeconds,
    contexts,
  }
}

/** Enrich session with form + Core profile data (Kernel identity is sparse). */
export function enrichSession(
  session: AuthSession,
  extras: {
    firstName?: string
    lastName?: string
    email?: string
    phone?: string
    userType?: UiUserType
    tenantId?: string
    organizationId?: string
    clientId?: string
    deliveryPersonId?: string
    actorId?: string
  }
): AuthSession {
  const userType = extras.userType || session.userType
  return {
    ...session,
    firstName: extras.firstName || session.firstName,
    lastName: extras.lastName || session.lastName,
    email: extras.email || session.email,
    phone: extras.phone || session.phone,
    userType,
    tenantId: extras.tenantId || session.tenantId,
    organizationId: extras.organizationId || session.organizationId,
    actorId: extras.actorId || session.actorId,
    clientId: extras.clientId || session.clientId,
    deliveryPersonId: extras.deliveryPersonId || session.deliveryPersonId,
  }
}

export function splitUsername(username?: string | null): { firstName: string; lastName: string } {
  const parts = String(username || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return { firstName: '', lastName: '' }
  if (parts.length === 1) return { firstName: parts[0], lastName: '' }
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') }
}

/** Build UI session from ContextualLoginResponse / LoginResponse */
export function mapSessionFromSelect(data: any): AuthSession {
  const session = data?.session || data || {}
  const accessToken = String(session.accessToken || session.token || '')
  const authorities = Array.isArray(session.authorities) ? session.authorities.map(String) : []
  const userType = mapAuthoritiesToUserType(authorities)
  const { firstName, lastName } = splitUsername(session.username)
  const email = String(session.email || session.username || '')
  const id = String(session.id || session.userId || '')
  // Le Core résout le tenant à partir du claim `tid` du JWT (l'en-tête X-Tenant-Id est ignoré).
  // `session.tenantId` peut différer (ex. « Mon espace » vs « Espace partagé »).
  const claims = accessToken ? decodeJwtClaims(accessToken) : {}
  const jwtTenantId = claims.tid ? String(claims.tid) : undefined

  return {
    token: accessToken,
    refreshToken: session.refreshToken ? String(session.refreshToken) : undefined,
    sessionToken: session.sessionToken ? String(session.sessionToken) : undefined,
    expiresInSeconds: session.expiresInSeconds,
    id,
    firstName,
    lastName,
    email,
    phone: String(session.phoneNumber || session.phone || ''),
    userType,
    isActive: String(session.status || 'ACTIVE').toUpperCase() !== 'DISABLED',
    tenantId:
      jwtTenantId ||
      (data?.selectedTenantId
        ? String(data.selectedTenantId)
        : session.tenantId
          ? String(session.tenantId)
          : undefined),
    actorId: session.actorId ? String(session.actorId) : undefined,
    organizationId: data?.selectedOrganizationId ? String(data.selectedOrganizationId) : undefined,
    authorities,
    // Les identifiants métier viennent du profil Core (/me), jamais de l'id utilisateur Kernel.
    clientId: undefined,
    deliveryPersonId: undefined,
  }
}

export function applyRefreshToSession(
  current: AuthSession,
  refreshData: any
): AuthSession {
  const accessToken = String(refreshData?.accessToken || refreshData?.token || current.token)
  const refreshToken = refreshData?.refreshToken
    ? String(refreshData.refreshToken)
    : current.refreshToken
  return {
    ...current,
    token: accessToken,
    refreshToken,
    expiresInSeconds:
      refreshData?.accessExpiresInSeconds ??
      refreshData?.expiresInSeconds ??
      current.expiresInSeconds,
  }
}

/** « 4.8 (12) » ou « Nouveau » tant qu'aucune évaluation n'a été reçue. */
export function ratingLabel(stats: ProfileStats): string {
  if (!stats.ratingCount || stats.ratingScore == null) return translate('profile.rating.new')
  return `${stats.ratingScore.toFixed(1)} (${stats.ratingCount})`
}
