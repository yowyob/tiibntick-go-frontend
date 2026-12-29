'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  applyRead,
  describeChatError,
  markFailed,
  markSending,
  mergeMessages,
  optimisticMessage,
  removeLocal,
  unreadCount,
  type ChatErrorKey,
  type ChatSender,
  type ViewMessage,
} from '@/lib/chat'
import { isContentMasked } from '@/lib/parcelCodes'
import { listParcelMessages, markParcelRead, openParcelStream, postParcelMessage } from '@/services/parcelChatService'

const FALLBACK_POLL_MS = 15_000

const token = () => (typeof window !== 'undefined' ? localStorage.getItem('token') : null)

export interface UseParcelChat {
  messages: ViewMessage[]
  loading: boolean
  /** Raison pour laquelle la conversation n'a pas pu être chargée ; `null` sinon. */
  loadError: ChatErrorKey | null
  reload: () => void
  /** Flux en direct établi. */
  live: boolean
  unread: number
  send: (text: string) => Promise<void>
  retry: (clientKey: string) => Promise<void>
  discard: (clientKey: string) => void
  /** Le Core a masqué un code à 6 chiffres tapé dans le dernier message envoyé (`warning: CONTENT_MASKED`) : l'auteur est prévenu. */
  contentMasked: boolean
  dismissContentMasked: () => void
}

/**
 * Une conversation du colis (la paire « moi + un interlocuteur ») : lecture, flux du Core, repli par interrogation,
 * envoi optimiste et accusés de lecture. Un message `CODE` arrive masqué ; le code ne passe jamais par ici.
 */
export function useParcelChat(args: { deliveryId: string; withKey: string | null; me: ChatSender; enabled: boolean }): UseParcelChat {
  const { deliveryId, withKey, me, enabled } = args
  const active = enabled && !!deliveryId && !!withKey
  const [messages, setMessages] = useState<ViewMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<ChatErrorKey | null>(null)
  const [live, setLive] = useState(false)
  const [contentMasked, setContentMasked] = useState(false)
  const meRef = useRef(me)
  meRef.current = me
  /** Conversation affichée à l'instant : une réponse qui arrive pour une autre (changement d'interlocuteur) est jetée. */
  const shown = useRef('')
  shown.current = `${deliveryId}|${withKey ?? ''}`
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    if (!deliveryId || !withKey) return
    const mine = `${deliveryId}|${withKey}`
    try {
      const data = await listParcelMessages(deliveryId, withKey)
      if (shown.current !== mine) return
      setMessages((prev) => mergeMessages(prev, data))
      setLoadError(null)
    } catch (err) {
      if (shown.current === mine) setLoadError(describeChatError(err))
    }
  }, [deliveryId, withKey])

  // Chargement initial, relancé quand on change d'interlocuteur.
  useEffect(() => {
    if (!active) return
    setMessages([])
    setLoadError(null)
    setContentMasked(false)
    setLoading(true)
    const mine = `${deliveryId}|${withKey ?? ''}`
    void load().finally(() => { if (shown.current === mine) setLoading(false) })
  }, [active, load, deliveryId, withKey])

  useEffect(() => {
    if (!active || !withKey) return
    const stop = openParcelStream(
      deliveryId,
      withKey,
      token,
      (ev) => {
        if (ev.type === 'message') setMessages((prev) => mergeMessages(prev, [ev.message]))
        else if (ev.type === 'read') setMessages((prev) => applyRead(prev, ev.actorId, ev.readAt))
        else if (ev.type === 'edited' || ev.type === 'removed' || ev.type === 'reaction' || ev.type === 'pinned') void load()
      },
      (status) => {
        setLive(status === 'open')
        // Un événement a pu être manqué entre deux connexions : on se resynchronise.
        if (status === 'open') void load()
      },
    )
    return () => {
      stop()
      setLive(false)
    }
  }, [active, deliveryId, withKey, load])

  useEffect(() => {
    if (!active || live) return
    const t = setInterval(() => void load(), FALLBACK_POLL_MS)
    return () => clearInterval(t)
  }, [active, live, load])

  const unread = useMemo(() => unreadCount(messages, me.id), [messages, me.id])

  // Accusé de lecture seulement quand la conversation est ouverte et visible.
  useEffect(() => {
    if (!active || !withKey || unread === 0) return
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
    if (readTimer.current) clearTimeout(readTimer.current)
    readTimer.current = setTimeout(() => { void markParcelRead(deliveryId, withKey).catch(() => undefined) }, 400)
    return () => { if (readTimer.current) clearTimeout(readTimer.current) }
  }, [active, unread, deliveryId, withKey])

  const transmit = useCallback(async (clientKey: string, text: string) => {
    if (!withKey) return
    const mine = `${deliveryId}|${withKey}`
    try {
      const saved = await postParcelMessage(deliveryId, withKey, text)
      // La personne a changé d'interlocuteur pendant l'envoi : le message est parti, il se relira dans sa conversation.
      if (shown.current !== mine) return
      // L'avertissement ne concerne que l'auteur et que cet envoi : il ne reste pas sur le message.
      const { warning: _warning, ...message } = saved
      setContentMasked(isContentMasked(saved))
      // La réponse REMPLACE le message optimiste par sa clé locale : le Core a pu masquer un code tapé en clair, le texte confirmé
      // n'est alors plus celui de l'optimiste (la fusion par texte le laisserait affiché, code visible, à jamais « en envoi »).
      setMessages((prev) => mergeMessages(removeLocal(prev, clientKey), [message]).map((m) => (m.id === message.id ? { ...m, clientKey } : m)))
    } catch (err) {
      if (shown.current === mine) setMessages((prev) => markFailed(prev, clientKey, describeChatError(err)))
    }
  }, [deliveryId, withKey])

  const send = useCallback(async (text: string) => {
    const content = text.trim()
    if (!content) return
    const clientKey = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now())
    setMessages((prev) => [...prev, optimisticMessage({ clientKey, announcementId: deliveryId, me: meRef.current, content })])
    await transmit(clientKey, content)
  }, [deliveryId, transmit])

  const retry = useCallback(async (clientKey: string) => {
    let text = ''
    setMessages((prev) => {
      text = prev.find((m) => m.clientKey === clientKey)?.content ?? ''
      return markSending(prev, clientKey)
    })
    if (text) await transmit(clientKey, text)
  }, [transmit])

  const discard = useCallback((clientKey: string) => setMessages((prev) => removeLocal(prev, clientKey)), [])

  const reload = useCallback(() => {
    setLoading(true)
    const mine = `${deliveryId}|${withKey ?? ''}`
    void load().finally(() => { if (shown.current === mine) setLoading(false) })
  }, [load, deliveryId, withKey])

  const dismissContentMasked = useCallback(() => setContentMasked(false), [])

  return { messages, loading, loadError, reload, live, unread, send, retry, discard, contentMasked, dismissContentMasked }
}
