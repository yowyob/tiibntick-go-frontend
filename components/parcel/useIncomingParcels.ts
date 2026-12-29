'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { INCOMING_PAGE_SIZE, mergeIncoming, type IncomingParcel } from '@/lib/incomingParcels'
import { onNewNotifications } from '@/lib/inboxEvents'
import { listIncomingParcels } from '@/services/parcelCodeService'

export interface IncomingState {
  items: IncomingParcel[]
  /** Première lecture en cours (squelette). */
  loading: boolean
  /** Première lecture ratée, rien à montrer : « Réessayer ». */
  error: unknown
  /** Une page suit (`hasMore` du Core). */
  hasMore: boolean
  loadingMore: boolean
  /** La page suivante a échoué : la liste déjà lue reste à l'écran. */
  moreError: unknown
  /** Rechargement manuel en cours alors que des colis sont déjà affichés. */
  refreshing: boolean
  /** Un rechargement a échoué alors que des colis sont affichés : on le dit sans les effacer. */
  refreshError: unknown
  reload: () => void
  loadMore: () => void
}

/**
 * Colis à recevoir, page par page. On suit `hasMore` (une page peut compter moins de lignes que `size` sans être la
 * dernière). Toutes les lectures sont des GET : un échec se reprend à la demande, jamais en boucle. Une réponse qui
 * arrive après un rechargement est ignorée.
 */
export function useIncomingParcels(opts: { size?: number; liveRefresh?: boolean } = {}): IncomingState {
  const { size = INCOMING_PAGE_SIZE, liveRefresh = true } = opts
  const [items, setItems] = useState<IncomingParcel[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<unknown>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState<unknown>(null)
  const seq = useRef(0)
  const lastPage = useRef(0)
  const moreBusy = useRef(false)
  const hasItems = useRef(false)

  const loadFirst = useCallback(async (mode: 'initial' | 'manual' | 'silent') => {
    const mine = ++seq.current
    moreBusy.current = false
    setLoadingMore(false)
    if (mode === 'manual') setRefreshing(true)
    try {
      const page = await listIncomingParcels(0, size)
      if (mine !== seq.current) return
      lastPage.current = page.page
      hasItems.current = page.items.length > 0
      setItems(page.items)
      setHasMore(page.hasMore)
      setError(null)
      setRefreshError(null)
      setMoreError(null)
    } catch (e) {
      if (mine !== seq.current) return
      // Rien d'affiché : l'erreur prend la place. Des colis déjà là : ils restent, l'échec est signalé à côté.
      if (hasItems.current) { if (mode !== 'silent') setRefreshError(e) } else setError(e)
    } finally {
      if (mine === seq.current) { setLoading(false); setRefreshing(false) }
    }
  }, [size])

  useEffect(() => { void loadFirst('initial') }, [loadFirst])

  // Une notification du Core (livreur en route, colis au relais…) : on relit la première page, sauf si la personne a déjà
  // descendu la liste (on ne lui retire pas ce qu'elle lit).
  useEffect(() => {
    if (!liveRefresh) return
    return onNewNotifications(() => { if (lastPage.current === 0 && !moreBusy.current) void loadFirst('silent') })
  }, [liveRefresh, loadFirst])

  const loadMore = useCallback(async () => {
    if (moreBusy.current) return
    moreBusy.current = true
    const mine = seq.current
    setLoadingMore(true)
    setMoreError(null)
    try {
      const page = await listIncomingParcels(lastPage.current + 1, size)
      if (mine !== seq.current) return
      lastPage.current = page.page
      setItems((cur) => mergeIncoming(cur, page.items))
      setHasMore(page.hasMore)
    } catch (e) {
      if (mine === seq.current) setMoreError(e)
    } finally {
      if (mine === seq.current) { moreBusy.current = false; setLoadingMore(false) }
    }
  }, [size])

  const reload = useCallback(() => {
    if (!hasItems.current) { setLoading(true); setError(null) }
    void loadFirst(hasItems.current ? 'manual' : 'initial')
  }, [loadFirst])

  return { items, loading, error, hasMore, loadingMore, moreError, refreshing, refreshError, reload, loadMore: () => void loadMore() }
}
