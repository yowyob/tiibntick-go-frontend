'use client'

import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'

/**
 * L'onglet actif d'un espace connecté, gardé dans l'adresse (`?tab=`) : recharger la page, revenir en arrière ou
 * partager le lien rouvre le même onglet. Un onglet inconnu retombe sur l'onglet de départ.
 */
export function useUrlTab(valid: readonly string[], initial: string): [string, (id: string) => void] {
  const searchParams = useSearchParams()
  const fromUrl = searchParams.get('tab')
  const [active, setActive] = useState(fromUrl && valid.includes(fromUrl) ? fromUrl : initial)

  // L'adresse change (lien, redirection interne) : l'onglet suit.
  useEffect(() => {
    if (fromUrl && valid.includes(fromUrl)) setActive(fromUrl)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromUrl])

  const select = useCallback((id: string) => {
    setActive(id)
    const url = new URL(window.location.href)
    if (id === initial) url.searchParams.delete('tab')
    else url.searchParams.set('tab', id)
    // Les paramètres d'une demande d'aide ne suivent pas hors de l'onglet d'aide.
    if (id !== 'support') for (const k of ['missionId', 'trackingCode', 'action', 'platform', 'respondentId']) url.searchParams.delete(k)
    window.history.replaceState(null, '', url.pathname + url.search)
  }, [initial])

  return [active, select]
}
