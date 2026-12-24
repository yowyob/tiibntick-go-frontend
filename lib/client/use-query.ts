'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchQuery, readQuery, subscribeQuery, writeQuery } from './query-cache'

export type QueryState<T> = {
  data: T | undefined
  error: unknown
  /** Vrai seulement tant qu'il n'y a encore rien à montrer ; une relecture derrière une valeur déjà affichée n'y compte pas. */
  loading: boolean
  /** Une relecture est en cours (la valeur affichée peut être légèrement périmée). */
  revalidating: boolean
  /** Relit les données (sans vider l'écran : l'ancienne valeur reste affichée pendant le rechargement). */
  reload: () => void
}

export type QueryOptions = {
  /**
   * Clé de cache partagée (ex. `parcels:${pointId}`). Sans clé : pas de cache, chaque écran relit ce qu'il affiche.
   * La clé doit contenir tout ce qui change le résultat ; le cache est déjà isolé par personne.
   */
  key?: string
  /** Durée pendant laquelle une valeur gardée est servie sans relire (20 s par défaut). */
  staleMs?: number
}

const DEFAULT_STALE_MS = 20_000

/**
 * Lecture de données : relancée quand `deps` change, protégée contre les réponses arrivées dans le désordre.
 * Avec `options.key` : cache partagé en « périmé pendant revalidation » (valeur gardée montrée tout de suite, relue si
 * trop vieille), requêtes identiques dédupliquées. Quand `deps` change SANS que la clé change (ex. un compteur
 * d'écriture), la lecture est forcée : c'est le signal « les données ont changé ».
 */
export function useQuery<T>(fetcher: () => Promise<T>, deps: unknown[], options: QueryOptions = {}): QueryState<T> {
  const { key, staleMs = DEFAULT_STALE_MS } = options
  const [data, setData] = useState<T>()
  const [error, setError] = useState<unknown>()
  const [loading, setLoading] = useState(true)
  const [revalidating, setRevalidating] = useState(false)
  const [tick, setTick] = useState(0)
  const seq = useRef(0)
  const latest = useRef(fetcher)
  latest.current = fetcher
  const lastKey = useRef<string | undefined>(undefined)
  const lastTick = useRef(0)

  useEffect(() => {
    const mine = ++seq.current
    const keyChanged = lastKey.current !== key
    const forced = tick !== lastTick.current || (!keyChanged && lastKey.current !== undefined)
    lastKey.current = key
    lastTick.current = tick

    const done = (value: T) => { if (mine !== seq.current) return; setData(value); setError(undefined); setLoading(false); setRevalidating(false) }
    const fail = (err: unknown) => { if (mine !== seq.current) return; setError(err); setLoading(false); setRevalidating(false) }

    if (!key) {
      setLoading(true)
      latest.current().then(done, fail)
      return
    }
    const cached = readQuery<T>(key, staleMs)
    if (cached) {
      setData(cached.data); setError(undefined); setLoading(false)
      if (cached.fresh && !forced) { setRevalidating(false); return }
    } else {
      setLoading(true)
    }
    setRevalidating(true)
    fetchQuery(key, () => latest.current()).then(done, fail)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  // Une écriture ailleurs (writeQuery / invalidateQueries) met cet écran à jour sans attendre.
  useEffect(() => {
    if (!key) return
    return subscribeQuery(key, () => {
      const c = readQuery<T>(key, staleMs)
      if (c) setData(c.data)
      else setTick((t) => t + 1)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data, error, loading, revalidating, reload }
}

/** Écrit une valeur dans le cache d'une clé (mise à jour optimiste, ou résultat d'une écriture déjà connu). */
export { writeQuery as setQueryData, invalidateQueries } from './query-cache'

/** Valeur retardée (saisie dans un champ de recherche). */
export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}
