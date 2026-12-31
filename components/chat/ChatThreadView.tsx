import { motion } from 'framer-motion'
import { AlertCircle, Check, CheckCheck, Clock, CornerUpLeft, Flag, MessageSquare, MoreHorizontal, Paperclip, Pencil, Pin, RotateCcw, SmilePlus, Trash2, TriangleAlert } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { EASE } from '@/components/motion/primitives'
import { Button } from '@/components/ui/button'
import { useI18n, useT } from '@/context/I18nContext'
import {
  buildThread,
  displayName,
  initials,
  canDelete,
  canEdit,
  formatBytes,
  isFinalChatError,
  QUICK_EMOJIS,
  reactionList,
  receiptOf,
  snippet,
  systemText,
  timeLabel,
  fullDateTimeLabel,
  type ChatAttachment,
  type ChatErrorKey,
  type MessageRun,
  type ViewMessage,
} from '@/lib/chat'
import { cn } from '@/lib/utils'

const roleLabel = (userType: string, t: (key: string) => string) =>
  userType === 'LIVREUR' ? t('chat.role.courier') : userType === 'RECIPIENT' ? t('chat.role.recipient') : userType === 'RELAY' ? t('chat.role.relay') : t('chat.role.client')

/** Points animés « est en train d'écrire ». */
export function TypingDots({ name }: { name: string }) {
  const t = useT()
  return (
    <div className="flex items-end gap-2" data-testid="typing-indicator" role="status" aria-live="polite">
      <div className="rounded-2xl rounded-bl-md border border-line bg-panel px-3 py-2.5">
        <span className="sr-only">{t('chat.chatthreadview.est_en_train_d_ecrire', { name })}</span>
        <span className="flex gap-1" aria-hidden>
          {[0, 150, 300].map((delay) => (
            <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-faint" style={{ animationDelay: `${delay}ms` }} />
          ))}
        </span>
      </div>
    </div>
  )
}

function ReceiptIcon({ m }: { m: ViewMessage }) {
  const t = useT()
  switch (receiptOf(m)) {
    case 'sending':
      return <Clock className="h-3 w-3" aria-label={t('chat.chatthreadview.envoi_en_cours')} />
    case 'failed':
      return <AlertCircle className="h-3 w-3" aria-label={t('chat.chatthreadview.echec_de_l_envoi')} />
    case 'read':
      return <CheckCheck className="h-3.5 w-3.5" aria-label={t('chat.chatthreadview.lu')} />
    default:
      return <Check className="h-3 w-3" aria-label={t('chat.chatthreadview.envoye')} />
  }
}

function Avatar({ run }: { run: MessageRun }) {
  return (
    <div
      className={cn(
        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold',
        run.sender.userType === 'LIVREUR' ? 'border-accent/30 bg-accent-soft text-accent-strong' : 'border-info/30 bg-info/10 text-info',
      )}
      aria-hidden
    >
      {initials(run.sender.firstName, run.sender.lastName)}
    </div>
  )
}

/** Actions disponibles sur un message (fournies par `tnt-chat-core` via le hook) ; absentes = lecture seule. */
export interface MessageActions {
  me: string
  onReply?: (m: ViewMessage) => void
  onEdit?: (id: string, text: string) => Promise<boolean>
  onDelete?: (id: string) => void
  onReact?: (id: string, emoji: string) => void
  onPin?: (id: string, value: boolean) => void
  onReport?: (id: string, reason: string) => Promise<boolean>
  onOpenFile?: (file: ChatAttachment) => void
}

const iconBtn = 'inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] text-mute transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-2'

function Bubble({ m, mine, first, last, locale, all, actions, renderCode, onRetry, onDiscard }: {
  m: ViewMessage
  mine: boolean
  first: boolean
  last: boolean
  locale: string
  all: ViewMessage[]
  actions?: MessageActions
  renderCode?: (m: ViewMessage, mine: boolean) => ReactNode
  onRetry?: (clientKey: string) => void
  onDiscard?: (clientKey: string) => void
}) {
  const t = useT()
  const failed = m.state === 'failed'
  const final = isFinalChatError(m.failReason)
  const [menu, setMenu] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [reporting, setReporting] = useState<string | null>(null)
  const [reported, setReported] = useState(false)
  const quoted = m.replyToId ? all.find((x) => x.id === m.replyToId) : undefined
  const reactions = reactionList(m)
  const interactive = !!actions && m.state === 'sent' && !m.removed

  // Un code de remise n'est jamais un texte : sa bulle dédiée le garde masqué tant que la personne ne le demande pas.
  if (m.kind === 'CODE' && renderCode) {
    return (
      <div className={cn('flex flex-col', mine ? 'items-end' : 'items-start')} data-testid="code-message">
        <div className="max-w-[92%]">{renderCode(m, mine)}</div>
        <span className="mt-0.5 px-1 text-[10px] text-faint tnum">{timeLabel(m.createdAt, locale)}</span>
      </div>
    )
  }

  return (
    <motion.div
      layout="position"
      initial={m.state === 'sent' ? { opacity: 0, y: 10, scale: 0.97 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, ease: EASE }}
      className={cn('group/msg flex flex-col', mine ? 'items-end' : 'items-start')}
    >
      <div className={cn('flex max-w-[92%] items-end gap-1', mine && 'flex-row-reverse')}>
        <div
          data-testid="chat-bubble"
          data-state={m.state}
          className={cn(
            'min-w-0 whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-[13.5px] leading-snug',
            mine ? cn('bg-ink text-paper', !first && 'rounded-tr-md', 'rounded-br-md') : cn('border border-line bg-panel text-ink', !first && 'rounded-tl-md', 'rounded-bl-md'),
            m.state === 'sending' && 'opacity-70',
            m.removed && 'border border-dashed border-line bg-transparent italic text-faint',
            failed && 'bg-bad text-white',
          )}
        >
          {m.pinned && !m.removed && <Pin aria-label={t('chat.pinned')} className="mb-0.5 mr-1 inline h-3 w-3 -rotate-45 opacity-70" />}
          {quoted && (
            <div data-testid="chat-quote" className={cn('mb-1.5 rounded-md border-l-2 px-2 py-1 text-[12px]', mine ? 'border-paper/50 bg-paper/10 text-paper/80' : 'border-accent bg-sunken text-mute')}>
              {snippet(quoted)}
            </div>
          )}
          {editing !== null ? (
            <form
              className="flex min-w-[14rem] flex-col gap-1.5"
              onSubmit={async (e) => { e.preventDefault(); if (editing.trim() && (await actions?.onEdit?.(m.id, editing))) setEditing(null) }}
            >
              <textarea autoFocus rows={2} value={editing} onChange={(e) => setEditing(e.target.value)} className="w-full resize-none rounded-md border border-line bg-panel px-2 py-1 text-[13px] text-ink" aria-label={t('chat.edit')} />
              <span className="flex justify-end gap-2 text-[12px]">
                <button type="button" onClick={() => setEditing(null)} className="underline">{t('chat.edit_cancel')}</button>
                <button type="submit" className="font-semibold underline">{t('chat.edit_save')}</button>
              </span>
            </form>
          ) : m.removed ? (
            t('chat.removed')
          ) : (
            m.content
          )}
          {!!m.attachments?.length && !m.removed && (
            <ul className="mt-1.5 space-y-1">
              {m.attachments.map((f, i) => (
                <li key={f.id ?? `${f.fileRef}-${i}`}>
                  <button type="button" data-testid="chat-attachment" onClick={() => actions?.onOpenFile?.(f)} className={cn('inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-left text-[12px]', mine ? 'border-paper/30 bg-paper/10' : 'border-line bg-sunken')}>
                    <Paperclip className="h-3 w-3 shrink-0" />
                    <span className="truncate">{f.fileName}</span>
                    <span className="shrink-0 opacity-70 tnum">{formatBytes(f.sizeBytes)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {/* L'heure de chaque message, pas seulement du dernier du groupe : un groupe peut durer plusieurs minutes. */}
          <span title={fullDateTimeLabel(m.createdAt, locale)} className={cn('ml-2 inline-flex items-center gap-1 align-bottom text-[10px] tnum', mine ? 'text-paper/70' : 'text-faint')}>
            {m.editedAt && !m.removed && <span className="italic">{t('chat.edited')}</span>}
            {timeLabel(m.createdAt, locale)}
            {mine && last && <ReceiptIcon m={m} />}
          </span>
        </div>
        {interactive && (
          <button type="button" aria-label={t('chat.message_actions')} aria-expanded={menu} onClick={() => setMenu((v) => !v)} className="rounded-full p-1 text-faint opacity-0 transition-opacity hover:bg-sunken hover:text-ink focus-visible:opacity-100 group-hover/msg:opacity-100 [@media(hover:none)]:opacity-100">
            <MoreHorizontal className="h-4 w-4" />
          </button>
        )}
      </div>

      {reactions.length > 0 && (
        <div className={cn('mt-1 flex flex-wrap gap-1', mine && 'justify-end')} data-testid="chat-reactions">
          {reactions.map(([emoji, n]) => (
            <button key={emoji} type="button" disabled={!interactive} onClick={() => actions?.onReact?.(m.id, emoji)} className="inline-flex items-center gap-1 rounded-full border border-line bg-panel px-1.5 py-0.5 text-[12px] tnum transition-colors enabled:hover:border-accent/50">
              <span aria-hidden>{emoji}</span>{n}
            </button>
          ))}
        </div>
      )}

      {interactive && menu && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-1 max-w-full rounded-lg border border-line bg-panel p-1.5 shadow-sm" role="group" aria-label={t('chat.message_actions')}>
          <div className="flex flex-wrap items-center gap-0.5">
            <SmilePlus className="mx-1 h-3.5 w-3.5 text-faint" aria-label={t('chat.react')} />
            {QUICK_EMOJIS.map((e) => (
              <button key={e} type="button" aria-label={`${t('chat.react')} ${e}`} onClick={() => { actions?.onReact?.(m.id, e); setMenu(false) }} className="rounded-md px-1.5 py-0.5 text-[15px] transition-transform hover:scale-125 hover:bg-sunken">{e}</button>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap gap-0.5 border-t border-hair pt-1">
            {actions?.onReply && <button type="button" className={iconBtn} onClick={() => { actions.onReply!(m); setMenu(false) }}><CornerUpLeft className="h-3.5 w-3.5" />{t('chat.reply')}</button>}
            {actions?.onEdit && canEdit(m, actions.me) && <button type="button" className={iconBtn} onClick={() => { setEditing(m.content); setMenu(false) }}><Pencil className="h-3.5 w-3.5" />{t('chat.edit')}</button>}
            {actions?.onPin && <button type="button" className={iconBtn} onClick={() => { actions.onPin!(m.id, !m.pinned); setMenu(false) }}><Pin className="h-3.5 w-3.5" />{m.pinned ? t('chat.unpin') : t('chat.pin')}</button>}
            {actions?.onDelete && canDelete(m, actions.me) && <button type="button" className={cn(iconBtn, 'hover:text-bad')} onClick={() => { actions.onDelete!(m.id); setMenu(false) }}><Trash2 className="h-3.5 w-3.5" />{t('chat.delete')}</button>}
            {actions?.onReport && m.senderId !== actions.me && <button type="button" className={cn(iconBtn, 'hover:text-bad')} onClick={() => { setReporting(''); setMenu(false) }}><Flag className="h-3.5 w-3.5" />{t('chat.report')}</button>}
          </div>
        </motion.div>
      )}

      {reporting !== null && (
        <form
          className="mt-1 w-72 max-w-full space-y-1.5 rounded-lg border border-line bg-panel p-2"
          onSubmit={async (e) => { e.preventDefault(); if (reporting.trim() && (await actions?.onReport?.(m.id, reporting.trim()))) { setReporting(null); setReported(true) } }}
        >
          <label className="text-[12px] text-mute" htmlFor={`report-${m.id}`}>{t('chat.report_reason')}</label>
          <textarea id={`report-${m.id}`} autoFocus rows={2} value={reporting} onChange={(e) => setReporting(e.target.value)} className="w-full resize-none rounded-md border border-line bg-paper px-2 py-1 text-[13px] text-ink" />
          <div className="flex justify-end gap-2 text-[12px]">
            <button type="button" onClick={() => setReporting(null)} className="underline">{t('chat.edit_cancel')}</button>
            <button type="submit" disabled={!reporting.trim()} className="font-semibold underline disabled:opacity-50">{t('chat.report_send')}</button>
          </div>
        </form>
      )}
      {reported && <p role="status" className="mt-1 text-[11.5px] text-ok">{t('chat.report_done')}</p>}

      {failed && m.clientKey && (
        <div className="mt-1 max-w-[85%] space-y-1 text-[11.5px] text-bad" role="alert">
          <p>{m.failReason ? t(m.failReason) : t('chat.chatthreadview.message_non_envoye')}</p>
          <div className="flex items-center gap-3">
            {!final && (
              <button type="button" className="inline-flex items-center gap-1 font-semibold underline" onClick={() => onRetry?.(m.clientKey!)}>
                <RotateCcw className="h-3 w-3" /> {t('expedition.routeexpedition.reessayer')}
              </button>
            )}
            <button type="button" className="inline-flex items-center gap-1 text-mute underline" onClick={() => onDiscard?.(m.clientKey!)}>
              <Trash2 className="h-3 w-3" /> {t('user.supprimer')}
            </button>
          </div>
        </div>
      )}
    </motion.div>
  )
}

export interface ChatThreadViewProps {
  messages: ViewMessage[]
  me: string
  peerName: string
  peerTyping?: boolean
  loading?: boolean
  /** La lecture a échoué et rien n'est affichable : état d'erreur avec « Réessayer ». */
  loadError?: ChatErrorKey | null
  onReload?: () => void
  now?: Date
  /** Bulle d'un message `CODE` (messagerie du colis) ; sans elle un tel message s'affiche comme un texte. */
  renderCode?: (m: ViewMessage, mine: boolean) => ReactNode
  /** Textes de l'état vide quand la conversation n'est pas une négociation. */
  emptyTitle?: string
  emptyHint?: string
  /** Actions de `tnt-chat-core` sur les messages ; sans elles la conversation est en lecture seule. */
  actions?: MessageActions
  onRetry?: (clientKey: string) => void
  onDiscard?: (clientKey: string) => void
}

/** Conversation : séparateurs de jour, séries de messages par auteur, accusés, saisie en cours. */
export function ChatThreadView({ messages, me, peerName, peerTyping, loading, loadError, onReload, now, actions, renderCode, emptyTitle, emptyHint, onRetry, onDiscard }: ChatThreadViewProps) {
  const t = useT()
  const { language } = useI18n()
  if (loading && messages.length === 0) {
    return (
      <div className="space-y-3 p-4" data-testid="chat-loading" aria-busy>
        {[60, 40, 70].map((w, i) => (
          <div key={i} className={cn('skeleton h-9 rounded-2xl', i % 2 ? 'ml-auto' : '')} style={{ width: `${w}%` }} />
        ))}
      </div>
    )
  }
  if (loadError && messages.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 py-10 text-center" data-testid="chat-error" role="alert">
        <TriangleAlert className="h-6 w-6 text-bad" aria-hidden />
        <p className="text-[13px] text-ink">{loadError === 'chat.err.forbidden' ? t('chat.load_error_forbidden') : t('chat.load_error')}</p>
        {loadError !== 'chat.err.forbidden' && onReload && (
          <Button type="button" size="sm" variant="outline" onClick={onReload}><RotateCcw />{t('expedition.routeexpedition.reessayer')}</Button>
        )}
      </div>
    )
  }
  if (messages.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 py-10 text-center" data-testid="chat-empty">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-accent/30 bg-accent-soft">
          <MessageSquare className="h-6 w-6 text-accent-strong" />
        </div>
        <p className="text-sm font-semibold text-ink">{emptyTitle ?? t('chat.chatthreadview.commencez_la_negociation')}</p>
        <p className="text-xs text-mute">{emptyHint ?? t('chat.chatthreadview.proposez_un_prix_un_horaire', { peerName })}</p>
      </div>
    )
  }

  const items = buildThread(messages, me, now, language)
  return (
    <div className="space-y-2 p-3" data-testid="chat-thread">
      {items.map((item) =>
        item.kind === 'day' ? (
          <div key={item.key} className="flex justify-center py-1" data-testid="day-separator">
            <span className="rounded-full border border-hair bg-sunken px-3 py-0.5 text-[11px] font-medium capitalize text-mute">{item.label}</span>
          </div>
        ) : item.kind === 'system' ? (
          <p key={item.key} data-testid="system-message" className="px-3 py-0.5 text-center text-[11.5px] italic text-mute">{systemText(item.message.content)}</p>
        ) : (
          <div key={item.key} className={cn('flex items-end gap-2', item.run.mine && 'flex-row-reverse')} data-testid="message-run">
            {!item.run.mine && <Avatar run={item.run} />}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              {!item.run.mine && (
                <p className="px-1 text-[11px] font-semibold text-mute">
                  {displayName(item.run.sender)}
                  {' · '}
                  {roleLabel(item.run.sender.userType, t)}
                </p>
              )}
              {item.run.messages.map((m, i) => (
                <Bubble key={m.clientKey ?? m.id} m={m} mine={item.run.mine} first={i === 0} last={i === item.run.messages.length - 1} locale={language} all={messages} actions={actions} renderCode={renderCode} onRetry={onRetry} onDiscard={onDiscard} />
              ))}
            </div>
          </div>
        ),
      )}
      {peerTyping && <TypingDots name={peerName} />}
    </div>
  )
}
