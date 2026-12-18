'use client'

import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BellOff, Bell, ChevronDown, CornerUpLeft, Loader2, MessageSquare, MoreVertical, Paperclip, Pin, Search, Send, ShieldBan, ShieldCheck, WifiOff, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { attachmentProblem, displayName, formatBytes, initials, MAX_ATTACHMENTS, MAX_MESSAGE_LENGTH, pinnedOf, quickReplies, snippet, type ViewMessage } from '@/lib/chat'
import { ChatThreadView } from '@/components/chat/ChatThreadView'
import { useChatUnread, useNegotiationChat } from '@/components/chat/useNegotiationChat'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { getEvidenceSignedUrl, uploadEvidenceFile } from '@/services/mediaEvidenceService'
import type { OutgoingFile } from '@/services/chatService'

type Props = {
  announcementId: string
  /** Identifiant de l'utilisateur connecté (= acteur Core). */
  currentUserId: string
  currentUserType?: string
  firstName?: string
  lastName?: string
  /** Livreur interlocuteur : requis côté client, ignoré côté livreur. */
  deliveryPersonId?: string
  peerName?: string
  /** Prix proposé, pour suggérer des réponses rapides pertinentes. */
  offeredPrice?: number
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
}

/**
 * Messagerie de négociation en direct entre le client et un livreur : flux poussé par le Core,
 * envoi optimiste avec reprise, accusés de lecture, « écrit… », compteur de non-lus.
 */
export default function NegotiationChat({
  announcementId,
  currentUserId,
  currentUserType,
  firstName = '',
  lastName = '',
  deliveryPersonId,
  peerName,
  offeredPrice,
  open: controlledOpen,
  onOpenChange,
  className,
}: Props) {
  const tr = useT()
  const t = useT()
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = (v: boolean) => {
    onOpenChange?.(v)
    if (controlledOpen === undefined) setInternalOpen(v)
  }

  const role: 'CLIENT' | 'LIVREUR' = currentUserType === 'LIVREUR' ? 'LIVREUR' : 'CLIENT'
  peerName = peerName || (role === 'LIVREUR' ? t('chat.role.client') : t('chat.role.courier'))
  const me = { id: currentUserId, firstName, lastName, userType: role }

  const chat = useNegotiationChat({ announcementId, me, deliveryPersonId, enabled: open && !!currentUserId })
  const closedUnread = useChatUnread({ announcementId, deliveryPersonId, enabled: !open && !!currentUserId })

  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<ViewMessage | null>(null)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [showPinned, setShowPinned] = useState(false)
  const [files, setFiles] = useState<Array<{ key: string; name: string; size: number; status: 'uploading' | 'ready'; ref?: OutgoingFile }>>([])
  const [fileProblem, setFileProblem] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [sending, setSending] = useState(false)
  const [showJump, setShowJump] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  // Reste collé en bas quand l'utilisateur y est ; sinon propose « nouveaux messages ».
  useLayoutEffect(() => {
    if (stickToBottom.current) {
      scrollToBottom()
      setShowJump(false)
    } else if (chat.messages.length > 0) {
      setShowJump(true)
    }
  }, [chat.messages, chat.peerTyping, scrollToBottom])

  useEffect(() => {
    if (open) {
      stickToBottom.current = true
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [open])

  // Zone de saisie : hauteur automatique (jusqu'à 5 lignes).
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }, [draft, open])

  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48
    stickToBottom.current = atBottom
    if (atBottom) setShowJump(false)
  }

  const submit = async (text = draft) => {
    const content = text.trim()
    const ready = files.filter((f) => f.status === 'ready' && f.ref).map((f) => f.ref!)
    if ((!content && ready.length === 0) || content.length > MAX_MESSAGE_LENGTH || sending || files.some((f) => f.status === 'uploading')) return
    setSending(true)
    stickToBottom.current = true
    setDraft('')
    const reply = replyTo
    setReplyTo(null)
    setFiles([])
    try {
      await chat.send(content, { replyTo: reply?.id ?? null, files: ready })
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  const addFiles = async (picked: FileList | null) => {
    if (!picked) return
    setFileProblem(null)
    for (const file of Array.from(picked)) {
      if (files.length >= MAX_ATTACHMENTS) { setFileProblem('chat.file.too_many'); break }
      const problem = attachmentProblem(file)
      if (problem) { setFileProblem(problem); continue }
      const key = `${file.name}-${file.size}-${Date.now()}`
      setFiles((prev) => [...prev, { key, name: file.name, size: file.size, status: 'uploading' }])
      try {
        const up = await uploadEvidenceFile(file)
        setFiles((prev) => prev.map((f) => (f.key === key ? { ...f, status: 'ready', ref: { fileRef: up.fileId, fileName: file.name, mimeType: file.type, sizeBytes: file.size } } : f)))
      } catch {
        setFiles((prev) => prev.filter((f) => f.key !== key))
        setFileProblem('chat.file.upload_failed')
      }
    }
    if (fileInput.current) fileInput.current.value = ''
  }

  const openFile = async (f: { fileRef: string }) => {
    try { window.open(await getEvidenceSignedUrl(f.fileRef), '_blank', 'noopener') } catch { setFileProblem('chat.file.open_failed') }
  }

  if (!open) {
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={cn('relative gap-2', className)}
        onClick={() => setOpen(true)}
      >
        <MessageSquare className="h-4 w-4" />
        {t('chat.negotiationchat.marchander')}
        {closedUnread > 0 && (
          <span
            data-testid="unread-badge"
            className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-bad px-1 text-[10px] font-bold text-white tnum"
          >
            {closedUnread > 9 ? '9+' : closedUnread}
          </span>
        )}
      </Button>
    )
  }

  const peer = chat.messages.find((m) => m.senderId !== currentUserId)?.sender
  const pinned = pinnedOf(chat.messages)
  const q = query.trim().toLowerCase()
  const visible = searching && q ? chat.messages.filter((m) => !m.removed && (m.content.toLowerCase().includes(q) || m.attachments?.some((f) => f.fileName.toLowerCase().includes(q)))) : chat.messages
  const writeBlocked = chat.closed
  const over = draft.length > MAX_MESSAGE_LENGTH
  const nearLimit = draft.length > MAX_MESSAGE_LENGTH * 0.85
  const replies = quickReplies(role, offeredPrice)

  return (
    <section
      aria-label={tr('chat.negotiationchat.conversation_avec', { peerName })}
      className={cn('flex flex-col overflow-hidden rounded-xl border border-line bg-panel', className)}
    >
      <header className="flex items-center gap-3 border-b border-line bg-sunken/60 px-3 py-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-paper">
          {initials(peerName.split(' ')[0], peerName.split(' ')[1])}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{peerName}</p>
          <p className="flex items-center gap-1.5 text-[11px] text-mute" data-testid="chat-status">
            {chat.peerTyping ? (
              <span className="font-medium text-accent-strong">{t('chat.negotiationchat.ecrit')}</span>
            ) : chat.live ? (
              <>
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ok" /> {t('chat.live')}
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" /> {t('chat.reconnecting')}
              </>
            )}
          </p>
        </div>
        <button type="button" onClick={() => setSearching((v) => !v)} aria-pressed={searching} className="rounded-full p-1.5 transition-colors hover:bg-sunken" aria-label={t('chat.search')}>
          <Search className="h-4 w-4 text-mute" />
        </button>
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="rounded-full p-1.5 transition-colors hover:bg-sunken" aria-label={t('chat.options')}><MoreVertical className="h-4 w-4 text-mute" /></button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 space-y-1 p-1.5">
            <button type="button" onClick={() => void chat.setMuted(!chat.muted)} className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[13px] hover:bg-sunken">
              {chat.muted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}{chat.muted ? t('chat.unmute') : t('chat.mute')}
            </button>
            {peer && (
              <button type="button" onClick={() => void chat.setBlocked(peer.id, !chat.blocked.has(peer.id))} className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[13px] hover:bg-sunken">
                {chat.blocked.has(peer.id) ? <ShieldCheck className="h-4 w-4" /> : <ShieldBan className="h-4 w-4" />}
                {chat.blocked.has(peer.id) ? t('chat.unblock', { name: peerName }) : t('chat.block', { name: peerName })}
              </button>
            )}
          </PopoverContent>
        </Popover>
        <button type="button" onClick={() => setOpen(false)} className="rounded-full p-1.5 transition-colors hover:bg-sunken" aria-label={t('chat.negotiationchat.fermer_la_conversation')}>
          <X className="h-4 w-4 text-mute" />
        </button>
      </header>

      {searching && (
        <div className="border-b border-line bg-panel px-3 py-2">
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('chat.search')} aria-label={t('chat.search')} className="h-8 w-full rounded-md border border-line bg-paper px-2 text-[13px] text-ink" />
        </div>
      )}
      {pinned.length > 0 && (
        <div className="border-b border-line bg-accent-soft/40 px-3 py-1.5 text-[12px]">
          <button type="button" onClick={() => setShowPinned((v) => !v)} aria-expanded={showPinned} className="flex w-full items-center gap-2 text-left text-ink">
            <Pin className="h-3.5 w-3.5 shrink-0 -rotate-45 text-accent-strong" />
            <span className="min-w-0 flex-1 truncate"><span className="font-medium">{t('chat.pinned')} ({pinned.length})</span> · {snippet(pinned[pinned.length - 1])}</span>
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', showPinned && 'rotate-180')} />
          </button>
          {showPinned && (
            <ul className="mt-1 space-y-1 border-t border-hair pt-1">
              {pinned.map((m) => <li key={m.id} className="truncate text-mute"><span className="font-medium text-ink">{displayName(m.sender)}</span> : {snippet(m)}</li>)}
            </ul>
          )}
        </div>
      )}
      <div className="relative bg-paper">
        <div ref={scroller} onScroll={onScroll} className="h-72 overflow-y-auto overscroll-contain scroll-smooth">
          <ChatThreadView
            messages={visible}
            me={currentUserId}
            peerName={peerName}
            peerTyping={chat.peerTyping}
            loading={chat.loading}
            loadError={chat.loadError}
            onReload={chat.reload}
            actions={{
              me: currentUserId,
              onReply: (m) => { setReplyTo(m); inputRef.current?.focus() },
              onEdit: chat.edit,
              onDelete: (id) => void chat.remove(id),
              onReact: (id, e) => void chat.react(id, e),
              onPin: (id, v) => void chat.pin(id, v),
              onReport: chat.report,
              onOpenFile: (f) => void openFile(f),
            }}
            onRetry={(k) => void chat.retry(k)}
            onDiscard={chat.discard}
          />
        </div>
        {showJump && (
          <button
            type="button"
            onClick={() => {
              stickToBottom.current = true
              scrollToBottom(true)
              setShowJump(false)
            }}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-accent-strong px-3 py-1 text-xs font-medium text-accent-ink shadow-lg"
          >
            <ChevronDown className="h-3.5 w-3.5" /> {t('chat.negotiationchat.nouveaux_messages')}
          </button>
        )}
      </div>

      {chat.messages.length === 0 && !chat.loading && !draft && (
        <div className="flex gap-1.5 overflow-x-auto border-t border-line bg-panel px-2 pt-2" aria-label={t('chat.negotiationchat.reponses_rapides')}>
          {replies.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => void submit(r)}
              className="shrink-0 rounded-full border border-line bg-sunken px-3 py-1 text-xs text-ink transition-colors hover:border-accent/50 hover:bg-accent-soft"
            >
              {r}
            </button>
          ))}
        </div>
      )}

      <div className="border-t border-line bg-panel p-2">
        {(chat.actionError || fileProblem) && (
          <div role="alert" className="mb-2 flex items-start gap-2 rounded-md border border-bad/25 bg-bad/[0.05] px-2.5 py-1.5 text-[12px] text-ink">
            <span className="flex-1">{t((chat.actionError ?? fileProblem) as string)}</span>
            <button type="button" aria-label={t('chat.dismiss')} onClick={() => { chat.clearActionError(); setFileProblem(null) }}><X className="h-3.5 w-3.5" /></button>
          </div>
        )}
        {writeBlocked && <p role="status" className="mb-2 rounded-md border border-line bg-sunken px-2.5 py-1.5 text-[12px] text-mute">{t('chat.closed_note')}</p>}
        {peer && chat.blocked.has(peer.id) && <p role="status" className="mb-2 rounded-md border border-line bg-sunken px-2.5 py-1.5 text-[12px] text-mute">{t('chat.blocked_note')}</p>}
        {replyTo && (
          <div className="mb-2 flex items-center gap-2 rounded-md border-l-2 border-accent bg-sunken px-2.5 py-1.5 text-[12px]">
            <CornerUpLeft className="h-3.5 w-3.5 shrink-0 text-accent-strong" />
            <span className="min-w-0 flex-1 truncate"><span className="font-medium text-ink">{t('chat.replying_to', { name: displayName(replyTo.sender) })}</span> · <span className="text-mute">{snippet(replyTo)}</span></span>
            <button type="button" aria-label={t('chat.cancel_reply')} onClick={() => setReplyTo(null)}><X className="h-3.5 w-3.5" /></button>
          </div>
        )}
        {files.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-1.5">
            {files.map((f) => (
              <li key={f.key} className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-sunken px-2 py-1 text-[12px]">
                {f.status === 'uploading' ? <Loader2 className="h-3 w-3 animate-spin" aria-label={t('chat.attach_uploading')} /> : <Paperclip className="h-3 w-3" />}
                <span className="truncate">{f.name}</span><span className="text-faint tnum">{formatBytes(f.size)}</span>
                <button type="button" aria-label={t('chat.attach_remove', { name: f.name })} onClick={() => setFiles((prev) => prev.filter((x) => x.key !== f.key))}><X className="h-3 w-3" /></button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-end gap-2">
          <input ref={fileInput} type="file" multiple hidden accept="image/*,audio/*,video/*,application/pdf,text/plain" onChange={(e) => void addFiles(e.target.files)} />
          <Button type="button" size="icon" variant="ghost" className="h-9 w-9 shrink-0 rounded-full" disabled={writeBlocked} onClick={() => fileInput.current?.click()} aria-label={t('chat.attach')}><Paperclip className="h-4 w-4" /></Button>
          <Textarea
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              if (e.target.value) chat.notifyTyping()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void submit()
              }
            }}
            placeholder={role === 'LIVREUR' ? tr('chat.negotiationchat.ex_je_peux_le_faire') : tr('chat.negotiationchat.ex_pouvez_vous_descendre_a')}
            aria-label={t('chat.negotiationchat.votre_message')}
            disabled={writeBlocked}
            className="min-h-9 resize-none py-2 text-sm"
          />
          <Button
            type="button"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-full"
            disabled={writeBlocked || sending || (!draft.trim() && !files.some((f) => f.status === 'ready')) || files.some((f) => f.status === 'uploading') || over}
            onClick={() => void submit()}
            aria-label={t('chat.negotiationchat.envoyer')}
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
        <div className="mt-1 flex items-center justify-between px-1 text-[10px] text-mute">
          <span>{t('chat.negotiationchat.entree_pour_envoyer_maj_entree')}</span>
          {nearLimit && (
            <span className={cn(over && 'font-semibold text-bad')}>
              {draft.length}/{MAX_MESSAGE_LENGTH}
            </span>
          )}
        </div>
      </div>
    </section>
  )
}
