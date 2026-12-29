'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import type { ParcelParties } from '@/lib/parcelCodes'
import { getParcelParties } from '@/services/parcelCodeService'

/** Lectures en vol ou toutes récentes, partagées entre le bouton d'entrée et la fenêtre (une seule requête par colis). */
const recent = new Map<string, { at: number; promise: Promise<ParcelParties> }>()
const SHARE_MS = 5_000

export function readParties(parcelId: string, fresh = false): Promise<ParcelParties> {
  const hit = recent.get(parcelId)
  if (!fresh && hit && Date.now() - hit.at < SHARE_MS) return hit.promise
  const promise = getParcelParties(parcelId)
  recent.set(parcelId, { at: Date.now(), promise })
  // Un échec ne se partage pas : la lecture suivante repart d'une requête neuve.
  promise.catch(() => { if (recent.get(parcelId)?.promise === promise) recent.delete(parcelId) })
  return promise
}

export const forgetParties = () => recent.clear()

export interface PartiesState {
  parties: ParcelParties | null
  loading: boolean
  error: unknown
  reload: () => void
}

/** Interlocuteurs d'un colis et identifiant de sa conversation : squelette, erreur avec réessai, contenu. */
export function useParcelParties(parcelId: string | undefined, enabled: boolean): PartiesState {
  const [parties, setParties] = useState<ParcelParties | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const seq = useRef(0)

  const load = useCallback(async (fresh: boolean) => {
    if (!parcelId) return
    const mine = ++seq.current
    setLoading(true)
    try {
      const p = await readParties(parcelId, fresh)
      if (mine !== seq.current) return
      setParties(p)
      setError(null)
    } catch (e) {
      if (mine === seq.current) setError(e)
    } finally {
      if (mine === seq.current) setLoading(false)
    }
  }, [parcelId])

  useEffect(() => { if (enabled) void load(false) }, [enabled, load])

  return { parties, loading, error, reload: () => void load(true) }
}
