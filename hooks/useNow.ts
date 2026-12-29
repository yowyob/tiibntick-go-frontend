'use client'

import { useEffect, useState } from 'react'

/**
 * L'heure courante, relue à chaque rendu et rendue à nouveau toutes les `everyMs` (30 s par défaut) : de quoi faire vivre un
 * « il reste X min » sans qu'il retarde entre deux battements (une liste qui arrive tard se lit à l'heure de son affichage).
 */
export function useNow(everyMs = 30_000): number {
  const [, beat] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => beat((n) => n + 1), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return Date.now()
}
