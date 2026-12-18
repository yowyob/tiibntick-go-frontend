'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  applyMeta,
  applyRead,
  describeChatError,
  markFailed,
  markSending,
  mergeMessages,
  optimisticMessage,
  removeLocal,
  shouldSendTyping,
  TYPING_TTL_MS,
  unreadCount,
  type ChatErrorKey,
  type ChatSender,
  type ViewMessage,
} from '@/lib/chat'
import {
  blockUser,
  deleteChatMessage,
  editChatMessage,
  getChatDetails,
  listBlockedUsers,
  listChatMessages,
  listChatThreads,
  markChatRead,
  openChatStream,
  pinChatMessage,
  postChatMessage,
  postRichChatMessage,
  reportChatMessage,
  sendChatTyping,
  setChatMuted,
  toggleChatReaction,
  unblockUser,
  type OutgoingFile,
} from '@/services/chatService'

const FALLBACK_POLL_MS = 15_000
const UNREAD_POLL_MS = 20_000

const token = () => (typeof window !== 'undefined' ? localStorage.getItem('token') : null)

export interface UseNegotiationChat {
  messages: ViewMessage[]
  loading: boolean
  /** Raison pour laquelle la conversation n'a pas pu être chargée (aucune lecture n'a abouti) ; `null` sinon. */
  loadError: ChatErrorKey | null
  reload: () => void
  /** true quand le flux en direct est établi. */
  live: boolean
  peerTyping: boolean
  unread: number
  /** La modération a fermé la conversation : on ne peut plus y écrire. */
  closed: boolean
  /** Dernière action (modifier, supprimer, réagir…) refusée par le Core : à afficher, effaçable. */
  actionError: ChatErrorKey | null
  clearActionError: () => void
  send: (text: string, extra?: { replyTo?: string | null; files?: OutgoingFile[] }) => Promise<void>
  edit: (messageId: string, text: string) => Promise<boolean>
  remove: (messageId: string) => Promise<void>
  react: (messageId: string, emoji: string) => Promise<void>
  pin: (messageId: string, value: boolean) => Promise<void>
  report: (messageId: string, reason: string) => Promise<boolean>
  /** Réglages de la conversation pour la personne connectée. */
  muted: boolean
  setMuted: (value: boolean) => Promise<void>
  /** Identifiants des personnes bloquées ; l'autre partie se bloque par son identifiant d'auteur. */
  blocked: Set<string>
  setBlocked: (userId: string, value: boolean) => Promise<void>
  retry: (clientKey: string) => Promise<void>
  discard: (clientKey: string) => void
  notifyTyping: () => void
}

/**
 * Orchestre une conversation : chargement, flux SSE du Core (messages, lecture, saisie), repli par
 * interrogation quand le flux est coupé, envoi optimiste avec reprise, accusés de lecture.
 */
export function useNegotiationChat(args: {
  announcementId: string
  me: ChatSender
  /** Livreur interlocuteur (côté client) ; inutile côté livreur. */
  deliveryPersonId?: string
  enabled: boolean
}): UseNegotiationChat {
  const { announcementId, me, deliveryPersonId, enabled } = args
  const [messages, setMessages] = useState<ViewMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<ChatErrorKey | null>(null)
  const [closed, setClosed] = useState(false)
  const [actionError, setActionError] = useState<ChatErrorKey | null>(null)
  const [muted, setMutedState] = useState(false)
  const [blocked, setBlockedSet] = useState<Set<string>>(new Set())
  const [live, setLive] = useState(false)
  const [peerTyping, setPeerTyping] = useState(false)
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastTypingSent = useRef(0)
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const meRef = useRef(me)
  meRef.current = me

  // Détails fournis par tnt-chat-core (réactions, épingles, modifications…) : leur absence ne gêne pas la conversation.
  const refreshDetails = useCallback(async () => {
    try {
      const meta = await getChatDetails(announcementId, deliveryPersonId)
      setMessages((prev) => applyMeta(prev, meta))
    } catch {
      /* la conversation reste lisible sans ces détails */
    }
  }, [announcementId, deliveryPersonId])

  const load = useCallback(async () => {
    try {
      const data = await listChatMessages(announcementId, deliveryPersonId)
      setMessages((prev) => mergeMessages(prev, data))
      setLoadError(null)
      void refreshDetails()
    } catch (err) {
      // Une lecture qui échoue est dite à l'écran (avec « Réessayer ») ; le flux ou le prochain sondage reprendra aussi.
      setLoadError(describeChatError(err))
    }
  }, [announcementId, deliveryPersonId, refreshDetails])

  // Chargement initial (réinitialisé quand on change de conversation).
  useEffect(() => {
    if (!enabled || !announcementId) return
    setMessages([])
    setClosed(false)
    setLoadError(null)
    setLoading(true)
    void load().finally(() => setLoading(false))
  }, [enabled, announcementId, deliveryPersonId, load])

  // Flux en direct.
  useEffect(() => {
    if (!enabled || !announcementId) return
    const stop = openChatStream(
      announcementId,
      deliveryPersonId,
      token,
      (ev) => {
        if (ev.type === 'message') {
          setMessages((prev) => mergeMessages(prev, [ev.message]))
          if (ev.message.senderId !== meRef.current.id) setPeerTyping(false)
        } else if (ev.type === 'read') {
          setMessages((prev) => applyRead(prev, ev.actorId, ev.readAt))
        } else if (ev.type === 'edited' || ev.type === 'removed' || ev.type === 'reaction' || ev.type === 'pinned') {
          if (ev.message) setMessages((prev) => mergeMessages(prev, [ev.message!]))
          void refreshDetails()
        } else if (ev.type === 'closed' || ev.type === 'reopened') {
          setClosed(ev.type === 'closed')
        } else if (ev.type === 'typing' && ev.actorId !== meRef.current.id) {
          setPeerTyping(true)
          if (typingTimer.current) clearTimeout(typingTimer.current)
          typingTimer.current = setTimeout(() => setPeerTyping(false), TYPING_TTL_MS)
        }
      },
      (status) => {
        setLive(status === 'open')
        // À chaque (re)connexion on se resynchronise : un événement a pu être manqué entre-temps.
        if (status === 'open') void load()
      },
    )
    return () => {
      stop()
      setLive(false)
      setPeerTyping(false)
      if (typingTimer.current) clearTimeout(typingTimer.current)
    }
  }, [enabled, announcementId, deliveryPersonId, load, refreshDetails])

  // Repli : sondage tant que le flux n'est pas établi.
  useEffect(() => {
    if (!enabled || live) return
    const t = setInterval(() => void load(), FALLBACK_POLL_MS)
    return () => clearInterval(t)
  }, [enabled, live, load])

  const unread = useMemo(() => unreadCount(messages, me.id), [messages, me.id])

  // Accusé de lecture : seulement quand la conversation est ouverte et visible.
  useEffect(() => {
    if (!enabled || unread === 0) return
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
    if (readTimer.current) clearTimeout(readTimer.current)
    readTimer.current = setTimeout(() => {
      void markChatRead(announcementId, deliveryPersonId).catch(() => undefined)
    }, 400)
    return () => {
      if (readTimer.current) clearTimeout(readTimer.current)
    }
  }, [enabled, unread, announcementId, deliveryPersonId])

  type Extra = { replyTo?: string | null; files?: OutgoingFile[] }
  const extras = useRef(new Map<string, Extra>())

  const transmit = useCallback(
    async (clientKey: string, text: string) => {
      try {
        const extra = extras.current.get(clientKey)
        // Texte simple : route du module Go-Freelancer. Réponse ou fichiers : tnt-chat-core (le seul à les accepter).
        const saved = extra?.replyTo || extra?.files?.length
          ? await postRichChatMessage(announcementId, text, deliveryPersonId, { replyTo: extra.replyTo, attachments: extra.files })
          : await postChatMessage(announcementId, text, deliveryPersonId)
        extras.current.delete(clientKey)
        setMessages((prev) => mergeMessages(prev, [saved]))
        if (extra) void refreshDetails()
      } catch (err) {
        const reason = describeChatError(err)
        if (reason === 'chat.err.closed') setClosed(true)
        setMessages((prev) => markFailed(prev, clientKey, reason))
      }
    },
    [announcementId, deliveryPersonId, refreshDetails],
  )

  const send = useCallback(
    async (text: string, extra?: Extra) => {
      const content = text.trim()
      if (!content && !extra?.files?.length) return
      const clientKey = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now())
      if (extra && (extra.replyTo || extra.files?.length)) extras.current.set(clientKey, extra)
      setMessages((prev) => mergeMessages(prev, []).concat({ ...optimisticMessage({ clientKey, announcementId, me: meRef.current, content }), replyToId: extra?.replyTo ?? null, attachments: extra?.files ?? [] }))
      await transmit(clientKey, content)
    },
    [announcementId, transmit],
  )

  const retry = useCallback(
    async (clientKey: string) => {
      let text = ''
      setMessages((prev) => {
        text = prev.find((m) => m.clientKey === clientKey)?.content ?? ''
        return markSending(prev, clientKey)
      })
      if (text) await transmit(clientKey, text)
    },
    [transmit],
  )

  const discard = useCallback((clientKey: string) => setMessages((prev) => removeLocal(prev, clientKey)), [])

  const notifyTyping = useCallback(() => {
    const now = Date.now()
    if (!shouldSendTyping(lastTypingSent.current, now)) return
    lastTypingSent.current = now
    void sendChatTyping(announcementId, deliveryPersonId).catch(() => undefined)
  }, [announcementId, deliveryPersonId])

  /** Une action sur un message : le refus du Core est dit à l'écran, jamais rejoué. */
  const act = useCallback(async (run: () => Promise<unknown>): Promise<boolean> => {
    try {
      await run()
      setActionError(null)
      void refreshDetails()
      return true
    } catch (err) {
      setActionError(describeChatError(err))
      return false
    }
  }, [refreshDetails])

  const edit = useCallback(async (messageId: string, text: string) => {
    const content = text.trim()
    if (!content) return false
    const ok = await act(() => editChatMessage(messageId, content))
    if (ok) setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content, editedAt: new Date().toISOString() } : m)))
    return ok
  }, [act])
  const remove = useCallback(async (messageId: string) => { await act(() => deleteChatMessage(messageId)) }, [act])
  const react = useCallback(async (messageId: string, emoji: string) => { await act(() => toggleChatReaction(messageId, emoji)) }, [act])
  const pin = useCallback(async (messageId: string, value: boolean) => { await act(() => pinChatMessage(messageId, value)) }, [act])
  const report = useCallback((messageId: string, reason: string) => act(() => reportChatMessage(messageId, reason)), [act])

  const setMuted = useCallback(async (value: boolean) => {
    if (await act(() => setChatMuted(announcementId, value, deliveryPersonId))) setMutedState(value)
  }, [act, announcementId, deliveryPersonId])

  useEffect(() => {
    if (!enabled) return
    void listBlockedUsers().then((ids) => setBlockedSet(new Set(ids))).catch(() => undefined)
  }, [enabled])
  const setBlocked = useCallback(async (userId: string, value: boolean) => {
    if (await act(() => (value ? blockUser(userId) : unblockUser(userId)))) {
      setBlockedSet((prev) => { const n = new Set(prev); if (value) n.add(userId); else n.delete(userId); return n })
    }
  }, [act])

  const reload = useCallback(() => {
    setLoading(true)
    void load().finally(() => setLoading(false))
  }, [load])

  return { messages, loading, loadError, reload, closed, actionError, clearActionError: () => setActionError(null), edit, remove, react, pin, report, muted, setMuted, blocked, setBlocked, live, peerTyping, unread, send, retry, discard, notifyTyping }
}

/** Compteur de non-lus d'une conversation fermée (interrogation légère). */
export function useChatUnread(args: { announcementId: string; deliveryPersonId?: string; enabled: boolean }): number {
  const { announcementId, deliveryPersonId, enabled } = args
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    if (!enabled || !announcementId) {
      setUnread(0)
      return
    }
    let stopped = false
    const poll = async () => {
      try {
        const threads = await listChatThreads(announcementId)
        const mine = deliveryPersonId ? threads.find((t) => t.deliveryPersonId === deliveryPersonId) : threads[0]
        if (!stopped) setUnread(mine?.unread ?? 0)
      } catch {
        /* silencieux : le badge n'est qu'un confort */
      }
    }
    void poll()
    const t = setInterval(poll, UNREAD_POLL_MS)
    return () => {
      stopped = true
      clearInterval(t)
    }
  }, [announcementId, deliveryPersonId, enabled])
  return unread
}
