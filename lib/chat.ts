import { translate } from '@/lib/i18n/global'
import { coreInstantToIso, normalizeCoreDates } from '@/lib/coreDates'
/**
 * Logique pure de la messagerie de négociation : fusion des messages (envoi optimiste, doublons,
 * ordre), groupement par jour et par auteur, accusés de lecture, réduction des événements en direct.
 * Aucun accès réseau ni DOM : tout est testable.
 */

export interface ChatSender {
  id: string
  firstName: string
  lastName: string
  userType: 'CLIENT' | 'LIVREUR' | string
}

export interface ChatAttachment {
  id?: string
  /** Clé de stockage du fichier (identifiant renvoyé par le module de fichiers à l'envoi). */
  fileRef: string
  fileName: string
  mimeType: string
  sizeBytes: number
}

/**
 * Ce que le module de négociation (Go-Freelancer) ne renvoie pas : modification, réponse, épingle, suppression,
 * pièces jointes et réactions. Ces informations viennent de `tnt-chat-core` et se fusionnent par identifiant.
 */
export interface ChatMeta {
  replyToId?: string | null
  editedAt?: string | null
  pinned?: boolean
  /** Supprimé par son auteur : la ligne reste, le texte est remplacé par le Core. */
  removed?: boolean
  attachments?: ChatAttachment[]
  /** Emoji → nombre de personnes. */
  reactions?: Record<string, number>
}

export interface ChatMessage extends ChatMeta {
  id: string
  announcementId: string
  /** Nature du message (messagerie commune) : TEXT, ATTACHMENT, SYSTEM (trace de la plateforme) ou CODE (code de remise, jamais en clair). */
  kind?: 'TEXT' | 'ATTACHMENT' | 'SYSTEM' | 'CODE' | string
  senderId: string
  content: string
  createdAt: string
  readAt?: string | null
  sender: ChatSender
  /** Avertissement donné à l'AUTEUR seul, sur la réponse à l'envoi : `CONTENT_MASKED` = un code à 6 chiffres tapé a été masqué. */
  warning?: string | null
}

/** Message affiché : réel ou en cours d'envoi / en échec côté navigateur. */
export interface ViewMessage extends ChatMessage {
  /** sent = confirmé par le Core ; sending / failed = local. */
  state: 'sent' | 'sending' | 'failed'
  /** Identifiant local, commun au message optimiste et à sa confirmation. */
  clientKey?: string
  /** Clé de traduction de la raison d'un échec d'envoi (voir `describeChatError`). */
  failReason?: ChatErrorKey
}

export type ChatErrorKey = 'chat.err.forbidden' | 'chat.err.closed' | 'chat.err.rate' | 'chat.err.invalid' | 'chat.err.offline' | 'chat.err.generic'

/**
 * Raison lisible d'un refus du Core sur la messagerie de négociation : 403 (pas participant, pas encore répondu à
 * l'annonce, ou bloqué), 409 (conversation fermée), 429 (trop de messages), 400 (message vide ou trop long).
 */
export function describeChatError(err: unknown): ChatErrorKey {
  const status = (err as { response?: { status?: number } })?.response?.status
  if (status === 403) return 'chat.err.forbidden'
  if (status === 409) return 'chat.err.closed'
  if (status === 429) return 'chat.err.rate'
  if (status === 400) return 'chat.err.invalid'
  if (!status) return 'chat.err.offline'
  return 'chat.err.generic'
}

/** Un refus définitif : réessayer tel quel ne servirait à rien. */
export const isFinalChatError = (key: ChatErrorKey | undefined) => key === 'chat.err.forbidden' || key === 'chat.err.closed' || key === 'chat.err.invalid'

export type ChatEvent =
  | { type: 'message'; message: ChatMessage }
  | { type: 'read'; actorId: string; readAt: string }
  | { type: 'typing'; actorId: string }
  /** Un message existant a changé (modifié, supprimé, réaction, épinglé) : on relit ses détails. */
  | { type: 'edited' | 'removed' | 'reaction' | 'pinned'; message?: ChatMessage }
  /** La modération a fermé / rouvert la conversation. */
  | { type: 'closed' | 'reopened' }

/** Décode un événement SSE du Core ; renvoie null pour tout ce qui n'est pas exploitable. */
export function parseChatEvent(data: string): ChatEvent | null {
  try {
    // Le flux en direct envoie les instants en secondes (1798740653.73…), comme le reste du Core : sans conversion, un
    // message reçu en direct se rangeait en janvier 1970. Les listes passent déjà par la conversion d'axios, pas le flux.
    const raw = normalizeCoreDates(JSON.parse(data))
    if (raw?.type === 'message' && raw.message?.id) return { type: 'message', message: raw.message as ChatMessage }
    if (raw?.type === 'read' && raw.actorId && raw.readAt) return { type: 'read', actorId: raw.actorId, readAt: raw.readAt }
    if (raw?.type === 'typing' && raw.actorId) return { type: 'typing', actorId: raw.actorId }
    if (['edited', 'removed', 'reaction', 'pinned'].includes(raw?.type)) {
      return { type: raw.type, message: raw.message?.id ? (raw.message as ChatMessage) : undefined }
    }
    if (raw?.type === 'closed' || raw?.type === 'reopened') return { type: raw.type }
  } catch {
    /* flux corrompu : ignoré */
  }
  return null
}

/** Instant d'un message en millisecondes ; un instant illisible compte comme « tout à la fin » plutôt que de casser le tri. */
export function messageTime(createdAt: unknown): number {
  const t = Date.parse(coreInstantToIso(createdAt) ?? '')
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t
}

/**
 * Ordre d'envoi : un message en cours d'envoi reste en bas jusqu'à sa confirmation (l'horloge de l'appareil peut
 * avancer ou retarder sur celle du Core) ; à égalité d'instant on garde l'ordre d'arrivée (le tri est stable),
 * jamais l'ordre alphabétique des identifiants, qui est aléatoire.
 */
const byTime = (a: ViewMessage, b: ViewMessage) => {
  const sendingA = a.state === 'sending'
  const sendingB = b.state === 'sending'
  if (sendingA !== sendingB) return sendingA ? 1 : -1
  const ta = messageTime(a.createdAt)
  const tb = messageTime(b.createdAt)
  if (ta === tb) return 0
  return ta < tb ? -1 : 1
}

/** Message optimiste créé au clic sur « Envoyer », avant la réponse du Core. */
export function optimisticMessage(args: {
  clientKey: string
  announcementId: string
  me: ChatSender
  content: string
  now?: Date
}): ViewMessage {
  return {
    id: `local-${args.clientKey}`,
    clientKey: args.clientKey,
    announcementId: args.announcementId,
    senderId: args.me.id,
    content: args.content,
    createdAt: (args.now ?? new Date()).toISOString(),
    readAt: null,
    sender: args.me,
    state: 'sending',
  }
}

/**
 * Fusionne des messages confirmés dans la liste affichée : pas de doublon par id, le message confirmé
 * remplace son équivalent optimiste (même auteur, même texte, encore en cours d'envoi), tri chronologique.
 */
export function mergeMessages(current: ViewMessage[], incoming: ChatMessage[]): ViewMessage[] {
  const out = [...current]
  for (const m of incoming) {
    const existing = out.findIndex((x) => x.id === m.id)
    if (existing >= 0) {
      out[existing] = { ...out[existing], ...m, state: 'sent' }
      continue
    }
    const pending = out.findIndex(
      (x) => x.state === 'sending' && x.senderId === m.senderId && x.content.trim() === m.content.trim(),
    )
    if (pending >= 0) {
      out[pending] = { ...m, state: 'sent', clientKey: out[pending].clientKey }
      continue
    }
    out.push({ ...m, state: 'sent' })
  }
  return out.sort(byTime)
}

/** Marque comme lus les messages de `readerIsOther` : l'autre partie vient de lire jusqu'à `readAt`. */
export function applyRead(messages: ViewMessage[], readerId: string, readAt: string): ViewMessage[] {
  return messages.map((m) =>
    m.state === 'sent' && m.senderId !== readerId && !m.readAt ? { ...m, readAt } : m,
  )
}

export function markFailed(messages: ViewMessage[], clientKey: string, failReason?: ChatErrorKey): ViewMessage[] {
  return messages.map((m) => (m.clientKey === clientKey && m.state === 'sending' ? { ...m, state: 'failed', failReason } : m))
}

export function markSending(messages: ViewMessage[], clientKey: string): ViewMessage[] {
  return messages.map((m) => (m.clientKey === clientKey ? { ...m, state: 'sending', failReason: undefined } : m))
}

export function removeLocal(messages: ViewMessage[], clientKey: string): ViewMessage[] {
  return messages.filter((m) => m.clientKey !== clientKey)
}

/** Nombre de messages de l'autre partie que `me` n'a pas encore lus. */
export function unreadCount(messages: ViewMessage[], me: string): number {
  return messages.filter((m) => m.state === 'sent' && m.senderId !== me && !m.readAt).length
}

export type Receipt = 'sending' | 'failed' | 'sent' | 'read'

export function receiptOf(m: ViewMessage): Receipt {
  if (m.state === 'sending') return 'sending'
  if (m.state === 'failed') return 'failed'
  return m.readAt ? 'read' : 'sent'
}

export interface MessageRun {
  authorId: string
  mine: boolean
  sender: ChatSender
  messages: ViewMessage[]
}

export type ThreadItem =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'run'; key: string; run: MessageRun }
  /** Trace posée par la plateforme : une ligne centrée, sans auteur. */
  | { kind: 'system'; key: string; message: ViewMessage }

/** « Aujourd'hui », « Hier » ou la date longue. */
export function dayLabel(iso: string, now: Date = new Date(), locale = 'fr'): string {
  const d = new Date(coreInstantToIso(iso) ?? iso)
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((startOf(now) - startOf(d)) / 86_400_000)
  if (diff === 0) return translate('chat.day.today')
  if (diff === 1) return translate('chat.day.yesterday')
  return d.toLocaleDateString(locale === 'en' ? 'en-GB' : 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(diff > 300 ? { year: 'numeric' } : {}) })
}

const RUN_GAP_MS = 5 * 60_000

/**
 * Découpe la conversation en séparateurs de jour et en « séries » de messages du même auteur
 * (interrompues par un changement de jour ou par plus de 5 minutes de silence).
 */
export function buildThread(messages: ViewMessage[], me: string, now: Date = new Date(), locale = 'fr'): ThreadItem[] {
  const items: ThreadItem[] = []
  let lastDay = ''
  let run: MessageRun | null = null
  let lastAt = 0
  for (const m of messages) {
    const day = new Date(coreInstantToIso(m.createdAt) ?? m.createdAt).toDateString()
    const at = messageTime(m.createdAt)
    if (day !== lastDay) {
      items.push({ kind: 'day', key: `day-${day}`, label: dayLabel(m.createdAt, now, locale) })
      lastDay = day
      run = null
    }
    if (m.kind === 'SYSTEM') {
      items.push({ kind: 'system', key: `system-${m.clientKey ?? m.id}`, message: m })
      run = null
      lastAt = at
      continue
    }
    if (!run || run.authorId !== m.senderId || at - lastAt > RUN_GAP_MS) {
      run = { authorId: m.senderId, mine: m.senderId === me, sender: m.sender, messages: [] }
      items.push({ kind: 'run', key: `run-${m.clientKey ?? m.id}`, run })
    }
    run.messages.push(m)
    lastAt = at
  }
  return items
}

export function initials(first?: string, last?: string): string {
  const out = `${(first ?? '').trim()[0] ?? ''}${(last ?? '').trim()[0] ?? ''}`.toUpperCase()
  return out || '?'
}

export function displayName(s: Pick<ChatSender, 'firstName' | 'lastName' | 'userType'>): string {
  const name = `${s.firstName ?? ''} ${s.lastName ?? ''}`.trim()
  return name || (s.userType === 'LIVREUR' ? translate('admin.livreur') : translate('chat.role.client'))
}

export function timeLabel(iso: string, locale = 'fr'): string {
  return new Date(coreInstantToIso(iso) ?? iso).toLocaleTimeString(locale === 'en' ? 'en-GB' : 'fr-FR', { hour: '2-digit', minute: '2-digit' })
}

/** Date et heure complètes d'un message (info-bulle), dans la langue active. */
export function fullDateTimeLabel(iso: string, locale = 'fr'): string {
  const d = new Date(coreInstantToIso(iso) ?? iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(locale === 'en' ? 'en-GB' : 'fr-FR', { dateStyle: 'full', timeStyle: 'short' })
}

/** Réponses rapides proposées selon le rôle : prix, horaires, confirmation. */
export function quickReplies(role: 'CLIENT' | 'LIVREUR', offeredPrice?: number): string[] {
  if (role === 'LIVREUR') {
    return [
      translate('lib.chat.c_est_d_accord_pour'),
      translate('chat.quick.in_30_min'),
      offeredPrice ? translate('lib.chat.je_peux_le_faire_a', { round: Math.round(offeredPrice * 1.1) }) : translate('lib.chat.pouvez_vous_ajuster_le_prix'),
      translate('lib.chat.pouvez_vous_m_envoyer_l'),
    ]
  }
  return [
    offeredPrice ? translate('lib.chat.pouvez_vous_descendre_a_fcfa', { round: Math.round(offeredPrice * 0.9) }) : translate('lib.chat.pouvez_vous_baisser_le_prix'),
    translate('lib.chat.quand_pouvez_vous_passer'),
    translate('lib.chat.c_est_d_accord_je'),
    translate('lib.chat.le_colis_est_fragile_merci'),
  ]
}

/** Durée pendant laquelle « écrit… » reste affiché sans nouveau signal. */
export const TYPING_TTL_MS = 4000
/** Délai minimal entre deux signaux de saisie envoyés au Core. */
export const TYPING_THROTTLE_MS = 2500

/** Faut-il envoyer un nouveau signal de saisie ? (anti-rafale) */
export function shouldSendTyping(lastSentAt: number, now: number): boolean {
  return now - lastSentAt >= TYPING_THROTTLE_MS
}

export const MAX_MESSAGE_LENGTH = 2000

// ── Ce qui vient de tnt-chat-core : modifier, répondre, réagir, épingler, joindre, signaler ──────────────────────

/** Fenêtre pendant laquelle l'auteur peut modifier son message (valeur par défaut du Core : 15 minutes). */
export const EDIT_WINDOW_MS = 15 * 60_000

/** Réactions proposées d'un geste. */
export const QUICK_EMOJIS = ['👍', '✅', '🙏', '❤️', '😂'] as const

/** Limites de tnt-chat-core pour les pièces jointes (5 fichiers de 25 Mo, types image/audio/vidéo/PDF/texte). */
export const MAX_ATTACHMENTS = 5
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024
export const ALLOWED_MIME_PREFIXES = ['image/', 'audio/', 'video/', 'application/pdf', 'text/plain']

/** Raison pour laquelle un fichier est refusé avant même l'envoi ; `null` s'il convient. */
export function attachmentProblem(file: Pick<File, 'type' | 'size'>): 'chat.file.type' | 'chat.file.size' | null {
  if (!ALLOWED_MIME_PREFIXES.some((p) => file.type.toLowerCase().startsWith(p))) return 'chat.file.type'
  if (file.size > MAX_ATTACHMENT_BYTES) return 'chat.file.size'
  return null
}

/** Colle les détails relus auprès de `tnt-chat-core` sur les messages affichés (par identifiant). */
export function applyMeta(messages: ViewMessage[], meta: Map<string, ChatMeta>): ViewMessage[] {
  if (meta.size === 0) return messages
  return messages.map((m) => {
    const x = meta.get(m.id)
    return x ? { ...m, replyToId: x.replyToId ?? null, editedAt: x.editedAt ?? null, pinned: !!x.pinned, removed: !!x.removed, attachments: x.attachments ?? [], reactions: x.reactions ?? {} } : m
  })
}

/** Le message peut-il encore être modifié par `me` ? (le dernier mot reste au Core, qui refuse hors fenêtre) */
export function canEdit(m: ViewMessage, me: string, now: number = Date.now()): boolean {
  return m.state === 'sent' && m.senderId === me && !m.removed && !!m.content && now - messageTime(m.createdAt) <= EDIT_WINDOW_MS
}

export const canDelete = (m: ViewMessage, me: string) => m.state === 'sent' && m.senderId === me && !m.removed

/** Messages épinglés, dans l'ordre de la conversation. */
export const pinnedOf = (messages: ViewMessage[]) => messages.filter((m) => m.pinned && !m.removed)

const SYSTEM_CODE_TRACE: Record<string, string> = {
  'de retrait': 'pickup',
  'de livraison': 'delivery',
  'de dépôt': 'deposit',
  'de sortie': 'exit',
}

/**
 * Texte d'une trace posée par la plateforme. Le Core écrit celle d'un envoi de code en français (« Code de retrait transmis
 * par la plateforme. ») : on la reconnaît pour la dire dans la langue de la personne ; toute autre trace est montrée telle quelle.
 */
export function systemText(content: string): string {
  const m = /^Code (de retrait|de livraison|de dépôt|de sortie) transmis par la plateforme\.$/.exec(content.trim())
  if (!m) return content
  return translate('chat.system.code_sent', { kind: translate(`parcel.kind.${SYSTEM_CODE_TRACE[m[1]]}`) })
}

/** Aperçu court d'un message cité ou épinglé. */
export function snippet(m: Pick<ViewMessage, 'content' | 'attachments' | 'removed' | 'kind'> | undefined, max = 90): string {
  if (!m) return ''
  if (m.removed) return translate('chat.removed')
  // Un code de remise ne s'affiche jamais dans un aperçu, même masqué par le Core.
  if (m.kind === 'CODE') return translate('parcel.code.snippet')
  const text = m.content.trim() || (m.attachments?.[0]?.fileName ?? '')
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** Réactions triées : les plus fréquentes d'abord. */
export const reactionList = (m: Pick<ViewMessage, 'reactions'>): Array<[string, number]> =>
  Object.entries(m.reactions ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])

export const formatBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} Mo` : n >= 1024 ? `${Math.round(n / 1024)} Ko` : `${n} o`)
