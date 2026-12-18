'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { fetchMyPhotoBlob, removeMyPhoto, uploadMyPhoto } from '@/services/profilePhotoService'

interface ProfilePhotoValue {
  /** Adresse locale (blob:) de l'image, ou null quand la personne n'a pas de photo. */
  url: string | null
  loading: boolean
  busy: boolean
  upload: (file: File) => Promise<void>
  remove: () => Promise<void>
  refresh: () => Promise<void>
}

const NONE: ProfilePhotoValue = {
  url: null, loading: false, busy: false,
  upload: async () => {}, remove: async () => {}, refresh: async () => {},
}

const Ctx = createContext<ProfilePhotoValue>(NONE)

/**
 * La photo du compte, chargée une fois pour toute l'application : l'en-tête, le menu et la page de profil
 * affichent la même image, et un changement se voit partout sans recharger.
 */
export function ProfilePhotoProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const current = useRef<string | null>(null)

  const show = useCallback((blob: Blob | null) => {
    if (current.current) URL.revokeObjectURL(current.current)
    current.current = blob ? URL.createObjectURL(blob) : null
    setUrl(current.current)
  }, [])

  const refresh = useCallback(async () => {
    if (!userId) { show(null); return }
    setLoading(true)
    try { show(await fetchMyPhotoBlob()) }
    catch { /* le Kernel peut être injoignable : on garde l'icône par défaut */ show(null) }
    finally { setLoading(false) }
  }, [userId, show])

  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => () => { if (current.current) URL.revokeObjectURL(current.current) }, [])

  const upload = useCallback(async (file: File) => {
    setBusy(true)
    try {
      await uploadMyPhoto(file)
      show(await fetchMyPhotoBlob())
    } finally { setBusy(false) }
  }, [show])

  const remove = useCallback(async () => {
    setBusy(true)
    try { await removeMyPhoto(); show(null) } finally { setBusy(false) }
  }, [show])

  const value = useMemo(() => ({ url, loading, busy, upload, remove, refresh }), [url, loading, busy, upload, remove, refresh])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useProfilePhoto(): ProfilePhotoValue {
  return useContext(Ctx)
}
