'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { QUEUE_EVENT, offlineFor } from '@/lib/offlineRuntime'
import { summaryMessage, type FlushResult } from '@/lib/offlineQueue'

const RETRY_MS = 30_000

export interface OfflineState {
  online: boolean
  pending: number
  stuck: number
  flushing: boolean
  flushNow: () => Promise<FlushResult | undefined>
  discardStuck: () => Promise<void>
}

/**
 * État réseau + file d'attente du livreur. Envoie la file dès que le réseau revient, puis toutes les 30 s
 * tant qu'il reste des actions ; `onSynced` permet de rafraîchir les livraisons après un envoi.
 */
export function useOfflineQueue(
  userId: string | undefined,
  opts: { onSynced?: (r: Extract<FlushResult, { status: 'synced' }>) => void; onNotify?: (m: ReturnType<typeof summaryMessage>) => void } = {},
): OfflineState {
  const [online, setOnline] = useState(true)
  const [pending, setPending] = useState(0)
  const [stuck, setStuck] = useState(0)
  const [flushing, setFlushing] = useState(false)
  const cb = useRef(opts)
  cb.current = opts

  const recount = useCallback(async () => {
    if (!userId) return
    const o = offlineFor(userId)
    setPending(await o.pendingCount())
    setStuck(await o.stuckCount())
  }, [userId])

  const flushNow = useCallback(async () => {
    if (!userId) return undefined
    setFlushing(true)
    try {
      const r = await offlineFor(userId).flush()
      if (r.status === 'synced') {
        cb.current.onNotify?.(summaryMessage(r))
        cb.current.onSynced?.(r)
      }
      return r
    } finally {
      setFlushing(false)
      void recount()
    }
  }, [userId, recount])

  useEffect(() => {
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine)
    const up = () => { setOnline(true); void flushNow() }
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    window.addEventListener(QUEUE_EVENT, recount)
    void recount().then(() => flushNow())
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
      window.removeEventListener(QUEUE_EVENT, recount)
    }
  }, [flushNow, recount])

  useEffect(() => {
    if (pending - stuck <= 0) return
    const t = setInterval(() => void flushNow(), RETRY_MS)
    return () => clearInterval(t)
  }, [pending, stuck, flushNow])

  const discardStuck = useCallback(async () => {
    if (userId) await offlineFor(userId).discardStuck()
    await recount()
  }, [userId, recount])

  return { online, pending, stuck, flushing, flushNow, discardStuck }
}
