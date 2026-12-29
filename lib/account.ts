/**
 * Statut de la personne côté TiiBnTick (D-257 à D-263) : sanction (restreint, suspendu, banni), identité vérifiée,
 * et les refus 403 que le Core renvoie pour ces motifs.
 *
 * Le Core répond 403 avec un code stable :
 *   ACCOUNT_RESTRICTED | ACCOUNT_SUSPENDED | ACCOUNT_BANNED  → { reason, until, support }
 *   IDENTITY_REQUIRED                                          → { scope: DELIVERY | WITHDRAWAL | RELAY_OPS | DECLARED_VALUE }
 *   TERMS_REQUIRED                                             → { termsVersion } : la version des conditions d'utilisation à accepter (D-377)
 * Un refus de compte est un état de la PERSONNE (pas une panne) : on le montre, on ne déconnecte pas.
 */
export type AccountStanding = 'ACTIVE' | 'RESTRICTED' | 'SUSPENDED' | 'BANNED'
export type IdentityStatus = 'PENDING' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED'

export interface MyAccount {
  userId: string
  status: AccountStanding
  statusReason?: string | null
  statusUntil?: string | null
  identityVerified: boolean
  identityStatus: IdentityStatus
  identityVerifiedAt?: string | null
  identityRejection?: string | null
  termsVersion?: string | null
  /** Date de lecture : sert à dater un statut affiché hors ligne (D-257 Q9). */
  fetchedAt?: string
}

export type Refusal =
  | { kind: 'ACCOUNT'; code: 'ACCOUNT_RESTRICTED' | 'ACCOUNT_SUSPENDED' | 'ACCOUNT_BANNED'; status: AccountStanding; reason?: string; until?: string | null }
  | { kind: 'IDENTITY'; code: 'IDENTITY_REQUIRED'; scope?: string }
  | { kind: 'TERMS'; code: 'TERMS_REQUIRED'; termsVersion?: string }

export const REFUSAL_EVENT = 'tnt:account-refusal'
const CACHE_KEY = 'tnt.account.v1'

const STANDING: Record<string, AccountStanding> = {
  ACCOUNT_RESTRICTED: 'RESTRICTED',
  ACCOUNT_SUSPENDED: 'SUSPENDED',
  ACCOUNT_BANNED: 'BANNED',
}

/** Lit un refus de compte ou d'identité dans une erreur axios ; null pour toute autre erreur. */
export function readRefusal(error: any): Refusal | null {
  if (error?.response?.status !== 403) return null
  const body = error.response.data
  const code = typeof body?.code === 'string' ? body.code : typeof body?.properties?.code === 'string' ? body.properties.code : ''
  if (code in STANDING) {
    return {
      kind: 'ACCOUNT',
      code: code as 'ACCOUNT_RESTRICTED' | 'ACCOUNT_SUSPENDED' | 'ACCOUNT_BANNED',
      status: STANDING[code],
      reason: typeof body.reason === 'string' && body.reason ? body.reason : undefined,
      until: typeof body.until === 'string' ? body.until : null,
    }
  }
  if (code === 'IDENTITY_REQUIRED') {
    return { kind: 'IDENTITY', code, scope: typeof body.scope === 'string' ? body.scope : body?.properties?.scope }
  }
  if (code === 'TERMS_REQUIRED') {
    const version = typeof body.termsVersion === 'string' ? body.termsVersion : body?.properties?.termsVersion
    return { kind: 'TERMS', code, termsVersion: typeof version === 'string' && version ? version : undefined }
  }
  return null
}

/** Normalise la réponse de GET /api/v1/users/me (enveloppe ApiResponse ou objet nu). */
export function toMyAccount(raw: any): MyAccount {
  const d = raw?.data?.userId ? raw.data : raw?.userId ? raw : (raw?.data ?? raw ?? {})
  const status = String(d.status ?? 'ACTIVE').toUpperCase()
  const identity = String(d.identityStatus ?? 'PENDING').toUpperCase()
  return {
    userId: String(d.userId ?? ''),
    status: (['RESTRICTED', 'SUSPENDED', 'BANNED'].includes(status) ? status : 'ACTIVE') as AccountStanding,
    statusReason: d.statusReason ?? null,
    statusUntil: d.statusUntil ?? null,
    identityVerified: d.identityVerified === true || identity === 'VERIFIED',
    identityStatus: (['UNDER_REVIEW', 'VERIFIED', 'REJECTED'].includes(identity) ? identity : 'PENDING') as IdentityStatus,
    identityVerifiedAt: d.identityVerifiedAt ?? null,
    identityRejection: d.identityRejection ?? null,
    termsVersion: d.termsVersion ?? null,
  }
}

export const isSanctioned = (a?: Pick<MyAccount, 'status'> | null): boolean => !!a && a.status !== 'ACTIVE'

/** Un compte restreint lit mais n'écrit pas ; suspendu ou banni ne fait rien (sauf écrire au support). */
export const canWrite = (a?: Pick<MyAccount, 'status'> | null): boolean => !a || a.status === 'ACTIVE'

export function emitRefusal(refusal: Refusal): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<Refusal>(REFUSAL_EVENT, { detail: refusal }))
}

/** Dernier statut connu, daté : affiché en lecture seule quand le réseau manque (D-257 Q9). */
export function saveAccount(account: MyAccount, now: Date = new Date()): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ...account, fetchedAt: now.toISOString() }))
  } catch {
    /* stockage plein ou refusé : le statut reste lisible en ligne */
  }
}

export function loadAccount(userId?: string): MyAccount | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const a = JSON.parse(raw) as MyAccount
    return userId && a.userId !== userId ? null : a
  } catch {
    return null
  }
}

export function clearAccount(): void {
  try {
    localStorage.removeItem(CACHE_KEY)
  } catch {
    /* rien à faire */
  }
}
