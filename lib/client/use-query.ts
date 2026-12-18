'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type QueryState<T> = {
  data: T | undefined
  error: unknown
  loading: boolean
  /** Relit les données (sans vider l'écran : l'ancienne valeur reste affichée pendant le rechargement). */
  reload: () => void
}

/**
 * Lecture de données : relancée quand `deps` change, protégée contre les réponses arrivées dans le désordre.
 * Pas de cache partagé : chaque écran relit ce qu'il affiche.
 */
export function useQuery<T>(fetcher: () => Promise<T>, deps: unknown[]): QueryState<T> {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<unknown>()
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const seq = useRef(0)
  const latest = useRef(fetcher)
  latest.current = fetcher

  useEffect(() => {
    const mine = ++seq.current
    setLoading(true)
    latest.current().then(
      (value) => {
        if (mine !== seq.current) return
        setData(value)
        setError(undefined)
        setLoading(false)
      },
      (err) => {
        if (mine !== seq.current) return
        setError(err)
        setLoading(false)
      },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data, error, loading, reload }
}

/** Valeur retardée (saisie dans un champ de recherche). */
export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}
