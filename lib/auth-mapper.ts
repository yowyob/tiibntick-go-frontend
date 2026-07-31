/**
 * Mapping Kernel / Core → modèle UI Go-Freelance.
 * Kernel: principal=email, accessToken=token
 * Rôles: FREELANCER→LIVREUR, TNT_ADMIN→ADMIN, CLIENT→CLIENT
 */

export type UiUserType = 'ADMIN' | 'CLIENT' | 'LIVREUR'

export type LoginContextOption = {
  contextId: string
  tenantId?: string
  userId?: string
  actorId?: string
  label: string
  organizationId?: string
  organizationCode?: string
  organizationName?: string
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
  authorities?: string[]
  clientId?: string
  deliveryPersonId?: string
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

/** Sign-up contexts (discover-sign-up-contexts) */
export function mapDiscoverSignUpContexts(data: any): {
  selectionToken: string
  expiresInSeconds?: number
  contexts: LoginContextOption[]
} {
  const selectionToken = String(data?.selectionToken || '')
  const contextsRaw = Array.isArray(data?.contexts) ? data.contexts : []
  const contexts: LoginContextOption[] = contextsRaw
    .filter((c: any) => c?.contextId)
    .map((c: any) => {
      const orgName = c.organizationName || c.organizationCode
      return {
        contextId: String(c.contextId),
        tenantId: c.tenantId ? String(c.tenantId) : undefined,
        organizationId: c.organizationId ? String(c.organizationId) : undefined,
        organizationCode: c.organizationCode ? String(c.organizationCode) : undefined,
        organizationName: c.organizationName ? String(c.organizationName) : undefined,
        label: orgName
          ? String(orgName)
          : c.tenantId
            ? `Espace ${String(c.tenantId).slice(0, 8)}…`
            : 'Contexte d’inscription',
      }
    })

  return {
    selectionToken,
    expiresInSeconds: data?.expiresInSeconds,
    contexts,
  }
}

/** Prefer a login context matching the signup tenant when several exist. */
export function pickPreferredLoginContext(
  contexts: LoginContextOption[],
  preferredTenantId?: string
): LoginContextOption | undefined {
  if (!contexts.length) return undefined
  if (preferredTenantId) {
    const match = contexts.find((c) => c.tenantId === preferredTenantId)
    if (match) return match
  }
  return contexts[0]
}

/** Build a Kernel-safe username from email / names. */
export function buildUsername(email: string, firstName?: string, lastName?: string): string {
  const fromEmail = String(email.split('@')[0] || '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 28)
  if (fromEmail.length >= 3) return fromEmail

  const fromName = `${firstName || ''}.${lastName || ''}`
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 24)
  const base = fromName.length >= 3 ? fromName : 'user'
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${base}${suffix}`.slice(0, 32)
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
    clientId:
      extras.clientId ||
      (userType === 'CLIENT' ? session.clientId || session.id : session.clientId),
    deliveryPersonId:
      extras.deliveryPersonId ||
      (userType === 'LIVREUR'
        ? session.deliveryPersonId || session.actorId || session.id
        : session.deliveryPersonId),
  }
}

function splitUsername(username?: string | null): { firstName: string; lastName: string } {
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
    tenantId: data?.selectedTenantId
      ? String(data.selectedTenantId)
      : session.tenantId
        ? String(session.tenantId)
        : undefined,
    actorId: session.actorId ? String(session.actorId) : undefined,
    organizationId: data?.selectedOrganizationId ? String(data.selectedOrganizationId) : undefined,
    authorities,
    clientId: userType === 'CLIENT' ? id || undefined : undefined,
    deliveryPersonId: userType === 'LIVREUR' ? (session.actorId || id || undefined) : undefined,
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
