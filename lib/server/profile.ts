import { getServerTranslator } from '@/lib/i18n/server'
/**
 * Résolution / création du profil métier TiiBnTick côté Core.
 *
 * Le Core identifie le profil par (acteur, tenant) lus dans le JWT (`actor`, `tid`) :
 *   GET  /api/v1/freelancers/me  |  GET /api/v1/clients/me   → 404 = pas de profil
 *   POST /api/v1/freelancers     |  POST /api/v1/clients     → crée le profil (+ rôle TNT)
 */
import {
  coreBearerRequest,
  getDefaultServiceZoneIds,
  type GatewayResult,
} from '@/lib/server/tnt-gateway'
import {
  applyProfiles,
  isStaffUserType,
  type AuthSession,
  type ProfileInfo,
  type ProfileRole,
  type ProfileStats,
} from '@/lib/auth-mapper'

export type { ProfileRole }

import { coreInstantToIso } from '@/lib/coreDates'

const str = (v: unknown): string | undefined =>
  v === null || v === undefined || v === '' ? undefined : String(v)

const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined

/** Note / ancienneté tels que renvoyés par `/me` (ratingScore/ratingTotal/createdAt, ou anciens noms). */
function toStats(p: any): ProfileStats {
  return {
    ratingScore: num(p?.ratingScore) ?? num(p?.averageRating),
    ratingCount: num(p?.ratingTotal) ?? num(p?.ratingCount),
    memberSince: coreInstantToIso(p?.createdAt),
  }
}

function toProfileInfo(role: ProfileRole, p: any): ProfileInfo {
  const identity = p?.identity || {}
  const [firstName, ...rest] = String(identity.displayName || '').trim().split(/\s+/)
  // Prénom/nom réels s'ils sont renvoyés (réponse du PUT identité), sinon découpage du nom d'affichage.
  const first = str(identity.firstName) ?? str(firstName)
  const last = str(identity.lastName) ?? str(rest.join(' '))
  if (role === 'freelancer') {
    return {
      role,
      // Les endpoints /api/freelancers/{id}, /policies… n'acceptent que l'id du PROFIL
      // (vérifié en réel : l'actorId renvoie 404). On garde l'actorId à part.
      deliveryPersonId: str(p?.id) ?? str(p?.actorId),
      actorId: str(p?.actorId),
      tenantId: str(p?.tenantId),
      firstName: first,
      lastName: last,
      email: str(identity.email),
      phone: str(identity.phoneNumber),
      stats: toStats(p),
    }
  }
  return {
    role,
    clientId: str(p?.id),
    actorId: str(p?.actorId),
    tenantId: str(p?.tenantId),
    firstName: first,
    lastName: last,
    email: str(identity.email),
    phone: str(identity.phoneNumber),
    stats: toStats(p),
  }
}

/**
 * « Pas de profil de ce type » : 404, mais aussi 200 sans données. `GET /api/v1/freelancers/me` répond ainsi 200 au corps
 * vide pour un compte sans profil livreur (le client répond 404) : ce n'est pas une panne, et ne pas le tolérer faisait
 * échouer toute la lecture des profils, donc la reconnexion d'un compte qui n'a qu'un profil client.
 */
export function isNoProfile(res: GatewayResult): boolean {
  return res.status === 404 || (res.ok && (res.data === null || res.data === undefined || res.data === ''))
}

async function getMe(role: ProfileRole, token: string): Promise<GatewayResult> {
  const path = role === 'freelancer' ? '/api/v1/freelancers/me' : '/api/v1/clients/me'
  return coreBearerRequest('GET', path, undefined, token)
}

/**
 * Cherche le profil de l'utilisateur courant. `prefer` est essayé en premier.
 * Retourne null si aucun profil n'existe (404 partout).
 * Lève une erreur sur tout statut autre que 2xx/404 (401, 5xx…) pour ne pas confondre
 * « pas de profil » et « Core en panne ».
 */
export async function fetchMyProfile(
  token: string,
  prefer: ProfileRole = 'freelancer',
): Promise<ProfileInfo | null> {
  const order: ProfileRole[] = prefer === 'freelancer' ? ['freelancer', 'client'] : ['client', 'freelancer']
  for (const role of order) {
    const res = await getMe(role, token)
    if (res.ok && res.data) return toProfileInfo(role, res.data)
    if (isNoProfile(res)) continue
    if (res.status !== 404) {
      throw new Error(res.message || (await getServerTranslator())('lib.server.profile.lecture_du_profil_impossible_http', { role, status: res.status }))
    }
  }
  return null
}

/**
 * Tous les profils du compte (livreur et/ou client). Mêmes règles d'erreur que fetchMyProfile :
 * 404 = pas de profil de ce type, tout autre statut non 2xx est levé.
 */
export async function fetchProfiles(token: string): Promise<ProfileInfo[]> {
  const roles: ProfileRole[] = ['freelancer', 'client']
  const results = await Promise.all(roles.map((r) => getMe(r, token)))
  const out: ProfileInfo[] = []
  for (const [i, res] of results.entries()) {
    if (res.ok && res.data) out.push(toProfileInfo(roles[i], res.data))
    else if (isNoProfile(res)) continue
    else if (res.status !== 404) {
      throw new Error(res.message || (await getServerTranslator())('lib.server.profile.lecture_du_profil_impossible_http', { role: roles[i], status: res.status }))
    }
  }
  return out
}

/**
 * Crée le profil demandé. Un 409 (déjà existant) est résolu via /me ; toute autre erreur
 * (dont 400 = validation) est remontée telle quelle.
 */
export async function createMyProfile(role: ProfileRole, token: string, preferredLanguage?: string): Promise<ProfileInfo> {
  // The language picked at creation is recorded by the Core on the account (one language for all its profiles).
  const language = preferredLanguage ? { preferredLanguage } : {}
  const body =
    role === 'freelancer'
      ? { serviceZoneIds: getDefaultServiceZoneIds(), availabilitySlots: [], ...language }
      : { ...language }
  const path = role === 'freelancer' ? '/api/v1/freelancers' : '/api/v1/clients'
  const res = await coreBearerRequest('POST', path, body, token)

  if (res.ok && res.data) return toProfileInfo(role, res.data)

  if (res.status === 409) {
    const existing = await fetchMyProfile(token, role)
    if (existing) return existing
  }
  const t = await getServerTranslator()
  throw new Error(
    t('lib.server.profile.creation_refused', {
      profile: role === 'freelancer' ? t('lib.server.profile.role_freelancer') : t('lib.server.profile.role_client'),
      status: res.status,
      reason: res.message || t('lib.server.profile.unknown_error'),
    }),
  )
}

export type FinalizeOptions = {
  /** Rôle voulu (inscription). */
  role?: ProfileRole
  /** true = créer le profil s'il manque (inscription). */
  createProfile?: boolean
  /** Langue choisie pour le compte (fr | en), enregistrée avec la création du profil. */
  preferredLanguage?: string
}

export type FinalizedSession = {
  session: AuthSession
  /** true si aucun profil TiiBnTick n'existe encore pour ce compte. */
  profileMissing?: boolean
  /** Message d'erreur si la création/lecture du profil a échoué (le compte reste connecté). */
  profileWarning?: string
}

/** Rattache le profil métier (lecture ou création) à une session fraîchement ouverte. */
export async function finalizeSession(
  session: AuthSession,
  opts: FinalizeOptions = {},
): Promise<FinalizedSession> {
  // Un médiateur / administrateur n'a ni profil client ni profil livreur : rien à rattacher.
  if (isStaffUserType(session.userType)) return { session }
  try {
    let created: ProfileInfo | null = null
    if (opts.createProfile && opts.role) {
      created = await createMyProfile(opts.role, session.token, opts.preferredLanguage)
    }
    // Un compte peut avoir les deux profils : on les charge tous, le rôle demandé devient actif.
    const profiles = await fetchProfiles(session.token)
    const list = created && !profiles.some((p) => p.role === created!.role) ? [...profiles, created] : profiles
    if (list.length === 0) return { session, profileMissing: true }
    return { session: applyProfiles(session, list, opts.role) }
  } catch (err: any) {
    return { session, profileWarning: err?.message || (await getServerTranslator())('lib.server.profile.profil_metier_indisponible') }
  }
}
