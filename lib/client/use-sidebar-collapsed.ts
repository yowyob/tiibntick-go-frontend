'use client'
import { useEffect, useState } from 'react'

const KEY = 'tnt-sidebar-collapsed'
const EVENT = 'tnt-sidebar-collapsed-change'

/** Menu latéral replié (icônes seules) ou déployé (icônes + noms) ; le choix est mémorisé sur l'appareil. */
export function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    const read = () => setCollapsed(localStorage.getItem(KEY) === '1')
    read()
    window.addEventListener(EVENT, read)
    window.addEventListener('storage', read)
    return () => { window.removeEventListener(EVENT, read); window.removeEventListener('storage', read) }
  }, [])
  const toggle = () => {
    localStorage.setItem(KEY, collapsed ? '0' : '1')
    window.dispatchEvent(new Event(EVENT))
  }
  return [collapsed, toggle]
}
