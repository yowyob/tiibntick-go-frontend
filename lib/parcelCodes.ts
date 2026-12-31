import { translate } from '@/lib/i18n/global'
import { decodeJwtClaims } from '@/lib/auth-mapper'
import type { ChatMessage } from '@/lib/chat'
import { coreInstantToIso } from '@/lib/coreDates'

/**
 * Codes de remise d'un colis (6 chiffres) et messagerie du colis.
 *
 *   PICKUP   code de retrait   : l'expéditeur le donne au livreur quand il prend le colis
 *   DELIVERY code de livraison : réservé au destinataire final, qui le donne au livreur (ou au point relais de destination)
 *   DEPOSIT  code de dépôt     : détenu par le guichet du point relais, que le livreur tape pour y déposer le colis
 *   EXIT     code de sortie    : détenu par le guichet, que le livreur tape pour reprendre le colis du relais
 *
 * Le livreur ne LIT jamais un code de lui-même : il le reçoit dans la messagerie du colis, ou le guichet le lui dicte.
 * Logique pure : aucun réseau, aucun DOM.
 */
export type HandoverCodeKind = 'PICKUP' | 'DELIVERY' | 'DEPOSIT' | 'EXIT'
export const HANDOVER_CODE_KINDS: HandoverCodeKind[] = ['PICKUP', 'DELIVERY', 'DEPOSIT', 'EXIT']

/** Durée pendant laquelle un code affiché reste lisible avant de se masquer de lui-même. */
export const REVEAL_MS = 20_000

/** Blocage annoncé par le Core après trop d'essais (environ 15 minutes) quand il ne dit pas la durée exacte. */
export const DEFAULT_BLOCK_SECONDS = 15 * 60

/** Code d'erreur stable du corps d'une réponse du Core (`code`, ou `properties.code` pour un ProblemDetail). */
export function errorCodeOf(err: any): string {
  const body = err?.response?.data
  if (typeof body?.code === 'string') return body.code
  if (typeof body?.properties?.code === 'string') return body.properties.code
  return ''
}

const statusOf = (err: any): number | undefined => err?.response?.status

// ── Saisie d'un code dans le changement de statut du livreur ─────────────────────────────────────────────────────

/** Ce que le Core a refusé dans la saisie d'un code (changement de statut). */
export type HandoverProblem =
  | { kind: 'INVALID' }
  | { kind: 'BLOCKED'; retryAfterSeconds: number }
  | { kind: 'NOT_DESTINATION_RELAY' }
  | { kind: 'IDENTITY_REQUIRED' }
  | { kind: 'MISSING' }

/** Un blocage plus long qu'une journée n'est pas crédible : on retombe sur le délai annoncé par défaut. */
const MAX_BLOCK_SECONDS = 24 * 3600

const positiveSeconds = (value: unknown): number | null => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= MAX_BLOCK_SECONDS ? Math.ceil(n) : null
}

/**
 * Durée du blocage, par ordre de confiance : `retryAfterSeconds` du corps (ou de `properties` pour un ProblemDetail), puis
 * l'en-tête `Retry-After` (en secondes), puis le nombre de minutes lu dans la phrase du Core (« réessayez dans 12
 * minute(s) »), puis 15 minutes si rien de tout cela n'est présent.
 */
export function blockSecondsFrom(err: any): number {
  const body = err?.response?.data
  const fromBody = positiveSeconds(body?.retryAfterSeconds) ?? positiveSeconds(body?.properties?.retryAfterSeconds)
  if (fromBody) return fromBody
  const headers = err?.response?.headers
  const raw = typeof headers?.get === 'function' ? headers.get('retry-after') : headers?.['retry-after'] ?? headers?.['Retry-After']
  const fromHeader = positiveSeconds(raw)
  if (fromHeader) return fromHeader
  const text = typeof body?.message === 'string' ? body.message : typeof body?.detail === 'string' ? body.detail : ''
  const minutes = /(\d+)\s*minute/i.exec(text)
  if (minutes) {
    const sec = positiveSeconds(Number(minutes[1]) * 60)
    if (sec) return Math.max(60, sec)
  }
  return DEFAULT_BLOCK_SECONDS
}

/** Reconnaît les refus propres aux codes de remise ; `null` pour toute autre erreur. */
export function readHandoverProblem(err: any, opts: { codeSent?: boolean } = {}): HandoverProblem | null {
  const status = statusOf(err)
  const code = errorCodeOf(err)
  if (status === 400 && code === 'INVALID_HANDOVER_CODE') return { kind: 'INVALID' }
  if (status === 429 && code === 'HANDOVER_CODE_BLOCKED') return { kind: 'BLOCKED', retryAfterSeconds: blockSecondsFrom(err) }
  if (status === 409 && code === 'NOT_DESTINATION_RELAY') return { kind: 'NOT_DESTINATION_RELAY' }
  if (status === 403 && code === 'IDENTITY_REQUIRED') return { kind: 'IDENTITY_REQUIRED' }
  // Le Core répond 400 sans corps quand le code manque ; si un code a bien été envoyé, ce 400 a une autre cause.
  if (status === 400 && !err?.response?.data && !opts.codeSent) return { kind: 'MISSING' }
  return null
}

/** Clé de traduction du message à montrer pour un refus de code. */
export function handoverProblemKey(p: HandoverProblem): string {
  switch (p.kind) {
    case 'INVALID': return 'parcel.handover.err_invalid'
    case 'BLOCKED': return 'parcel.handover.err_blocked'
    case 'NOT_DESTINATION_RELAY': return 'parcel.handover.err_not_destination'
    case 'IDENTITY_REQUIRED': return 'parcel.handover.err_identity'
    case 'MISSING': return 'parcel.handover.err_missing'
  }
}

/** Un blocage a une échéance : sans elle le compte à rebours n'a rien à compter. */
const blocks = new Map<string, number>()
export const blockKey = (deliveryId: string, kind: HandoverCodeKind) => `${deliveryId}:${kind}`

export function rememberBlock(key: string, retryAfterSeconds: number, now: number = Date.now()): number {
  const until = now + retryAfterSeconds * 1000
  blocks.set(key, until)
  return until
}

/** Secondes restantes avant la fin du blocage ; 0 quand il n'y en a plus. */
export function remainingBlockSeconds(key: string, now: number = Date.now()): number {
  const until = blocks.get(key)
  if (!until) return 0
  const left = Math.ceil((until - now) / 1000)
  if (left <= 0) { blocks.delete(key); return 0 }
  return left
}

export const forgetBlock = (key: string) => { blocks.delete(key) }

/** « 14:32 » pour le compte à rebours. */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// ── Interlocuteurs et messages du colis ──────────────────────────────────────────────────────────────────────────

export type ParcelRole = 'CLIENT' | 'FREELANCER' | 'RECIPIENT' | 'RELAY'

export interface ParcelParty {
  /** Ce que la messagerie appelle `with` : l'identifiant de la personne, ou celui du point relais pour son guichet. */
  key: string
  role: ParcelRole | string
  name: string
}

export interface ParcelParties {
  /** Identifiant de la LIVRAISON : c'est lui qui désigne la conversation du colis. */
  deliveryId: string
  needId: string | null
  status: string | null
  myRoles: string[]
  others: ParcelParty[]
}

export function normalizeParties(raw: any): ParcelParties {
  const d = raw?.data?.deliveryId ? raw.data : raw ?? {}
  return {
    deliveryId: String(d.deliveryId ?? ''),
    needId: d.needId != null ? String(d.needId) : null,
    status: d.status != null ? String(d.status) : null,
    myRoles: Array.isArray(d.myRoles) ? d.myRoles.map(String) : [],
    others: (Array.isArray(d.others) ? d.others : []).map((p: any) => ({
      key: String(p?.key ?? ''),
      role: String(p?.role ?? ''),
      name: typeof p?.name === 'string' ? p.name.trim() : '',
    })),
  }
}

/** La messagerie du colis n'existe pas pour cette personne : livraison sans besoin, colis inconnu ou autre participant. */
export function isParcelChatUnavailable(err: any): boolean {
  const status = statusOf(err)
  const code = errorCodeOf(err)
  // Un compte restreint ou suspendu est refusé en 403 : ce n'est pas l'absence de messagerie, la bannière du compte l'explique.
  if (code.startsWith('ACCOUNT_') || code === 'IDENTITY_REQUIRED') return false
  return code === 'PARCEL_WITHOUT_NEED' || code === 'PARCEL_NOT_FOUND' || status === 404 || status === 403
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Identifiant sous lequel le Core connaît la personne dans la messagerie (`senderId`, `read.actorId`) : le claim `sub` du
 * jeton (c'est lui que le Core lit pour tout appel), que `GET /users/me` renvoie aussi sous `userId`. Le claim `actor` du
 * Kernel est un AUTRE identifiant et ne convient pas. Ordre : `sub` du jeton, `userId` du compte, identifiant de session.
 */
export function chatSelfId(args: { token?: string | null; accountUserId?: string | null; sessionUserId?: string | null }): string {
  const sub = args.token ? decodeJwtClaims(args.token.trim()).sub : undefined
  if (typeof sub === 'string' && UUID_RE.test(sub)) return sub
  return args.accountUserId || args.sessionUserId || ''
}

export const isOwner = (p: Pick<ParcelParties, 'myRoles'>) => p.myRoles.includes('CLIENT')
export const isRecipient = (p: Pick<ParcelParties, 'myRoles'>) => p.myRoles.includes('RECIPIENT')

/**
 * Code que la personne peut envoyer à cet interlocuteur : le propriétaire envoie le code de retrait au livreur et le
 * code de livraison au destinataire (jamais au livreur). Les codes de dépôt et de sortie viennent du guichet.
 */
export function sendableKind(parties: Pick<ParcelParties, 'myRoles'>, to: Pick<ParcelParty, 'role'>): 'PICKUP' | 'DELIVERY' | null {
  if (!isOwner(parties)) return null
  if (to.role === 'FREELANCER') return 'PICKUP'
  if (to.role === 'RECIPIENT') return 'DELIVERY'
  return null
}

/** Le destinataire qui a reçu le code de livraison peut le transmettre au livreur ou au point relais de destination. */
export function forwardTargets(parties: ParcelParties): ParcelParty[] {
  if (!isRecipient(parties)) return []
  return parties.others.filter((p) => p.role === 'FREELANCER' || p.role === 'RELAY')
}

export function targetBody(party: Pick<ParcelParty, 'key' | 'role'>): { toUserId?: string; toRelayPointId?: string } {
  return party.role === 'RELAY' ? { toRelayPointId: party.key } : { toUserId: party.key }
}

export const partyRoleKey = (role: string): string =>
  role === 'FREELANCER' ? 'chat.role.courier' : role === 'RECIPIENT' ? 'chat.role.recipient' : role === 'RELAY' ? 'chat.role.relay' : 'chat.role.client'

/**
 * Message du Core (route commune de la messagerie) au format d'affichage. Un message `CODE` ne porte jamais le code :
 * son contenu est forcé à un repère neutre, pour qu'aucun aperçu ni titre ne puisse l'afficher.
 */
export function normalizeParcelMessage(raw: any, deliveryId: string): ChatMessage {
  const kind = typeof raw?.kind === 'string' ? raw.kind : 'TEXT'
  const role = String(raw?.sender?.role ?? '')
  return {
    id: String(raw?.id),
    announcementId: deliveryId,
    senderId: String(raw?.senderId ?? raw?.sender?.id ?? ''),
    content: kind === 'CODE' ? '[code]' : String(raw?.content ?? ''),
    createdAt: coreInstantToIso(raw?.createdAt) ?? new Date().toISOString(),
    readAt: coreInstantToIso(raw?.readAt) ?? null,
    sender: {
      id: String(raw?.sender?.id ?? raw?.senderId ?? ''),
      firstName: raw?.sender?.firstName ?? '',
      lastName: raw?.sender?.lastName ?? '',
      userType: role === 'FREELANCER' ? 'LIVREUR' : role || 'CLIENT',
    },
    kind,
    replyToId: raw?.replyToId ?? null,
    editedAt: coreInstantToIso(raw?.editedAt) ?? null,
    pinned: !!raw?.pinned,
    removed: !!raw?.removed,
    attachments: Array.isArray(raw?.attachments) ? raw.attachments : [],
    reactions: raw?.reactions && typeof raw.reactions === 'object' ? raw.reactions : {},
    ...(typeof raw?.warning === 'string' && raw.warning ? { warning: raw.warning } : {}),
  }
}

/** Le Core a masqué un code à 6 chiffres tapé dans un message : l'auteur doit passer par « Envoyer le code ». */
export const CONTENT_MASKED = 'CONTENT_MASKED'
export const isContentMasked = (m: { warning?: string | null } | null | undefined): boolean => m?.warning === CONTENT_MASKED

// ── Envoi, transfert et lecture d'un code ────────────────────────────────────────────────────────────────────────

const SEND_ERRORS: Record<string, string> = {
  REMOTE_SEND_NOT_ACKNOWLEDGED: 'parcel.err.remote_not_acknowledged',
  CODE_NOT_YOURS: 'parcel.err.code_not_yours',
  STEP_ALREADY_DONE: 'parcel.err.step_already_done',
  PARCEL_NOT_FOUND: 'parcel.err.parcel_not_found',
  PARCEL_WITHOUT_NEED: 'parcel.err.parcel_without_need',
  RECIPIENT_HAS_NO_ACCOUNT: 'parcel.err.recipient_has_no_account',
  DELIVERY_CODE_ONLY_FOR_RECIPIENT: 'parcel.err.delivery_code_only_recipient',
  WRONG_CODE_RECIPIENT: 'parcel.err.wrong_code_recipient',
  CODE_NOT_FORWARDABLE: 'parcel.err.code_not_forwardable',
  NOT_A_PARCEL_CODE: 'parcel.err.not_a_code',
  IDENTITY_REQUIRED: 'parcel.err.identity',
}

/** Clé de traduction du message à montrer quand le Core refuse l'envoi, le transfert ou la lecture d'un code. */
export function parcelCodeErrorKey(err: any): string {
  const byCode = SEND_ERRORS[errorCodeOf(err)]
  if (byCode) return byCode
  const status = statusOf(err)
  if (!status) return 'parcel.err.offline'
  if (status === 403) return 'parcel.err.forbidden'
  if (status === 404) return 'parcel.err.parcel_not_found'
  if (status === 429) return 'parcel.err.rate'
  return 'parcel.err.generic'
}

/** Une erreur qu'il est inutile de retenter telle quelle (le Core a décidé). */
export const isFinalCodeError = (err: any): boolean => {
  const status = statusOf(err)
  return !!status && status >= 400 && status < 500 && status !== 408 && status !== 429
}

export interface RevealedCode {
  messageId: string
  deliveryId: string
  kind: HandoverCodeKind
  state: 'OPEN' | 'DONE'
  /** Nul dès que l'étape est faite. */
  code: string | null
}

export function normalizeRevealed(raw: any): RevealedCode {
  const d = raw?.data?.messageId ? raw.data : raw ?? {}
  const kind = HANDOVER_CODE_KINDS.includes(d.kind) ? (d.kind as HandoverCodeKind) : 'PICKUP'
  const state = d.state === 'DONE' ? 'DONE' : 'OPEN'
  return {
    messageId: String(d.messageId ?? ''),
    deliveryId: String(d.deliveryId ?? ''),
    kind,
    state,
    code: state === 'OPEN' && typeof d.code === 'string' && d.code ? d.code : null,
  }
}

export const codeKindLabel = (kind: HandoverCodeKind): string => translate(`parcel.kind.${kind.toLowerCase()}`)
