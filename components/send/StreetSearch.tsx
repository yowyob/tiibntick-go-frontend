'use client'

import { Loader2, MapPin } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import { Input } from '@/components/ui/input'
import { useT } from '@/context/I18nContext'
import { fromPlace, mergeSuggestions, normalizeAddressSearch, type AddressSuggestion } from '@/lib/addressSearch'
import apiClient from '@/lib/axios'
import { autocompletePlaces, nearbyPlaces, searchPlaces } from '@/services/maps'
import { cn } from '@/lib/utils'

/**
 * Champ « rue / quartier » avec propositions du Core (`GET /api/addresses/search`). On peut aussi simplement taper :
 * les propositions aident (ville, quartier, coordonnées), elles ne sont jamais obligatoires.
 * Combobox accessible : flèches, Entrée, Échap.
 */
export function StreetSearch({
  value, city, near, onType, onPick, id, 'aria-invalid': invalid, 'aria-describedby': describedBy,
}: {
  value: string
  city?: string
  /** Position connue (par exemple celle de l'expéditeur) : un champ vide propose alors les lieux autour (places/nearby). */
  near?: { lat: number; lon: number }
  onType: (text: string) => void
  onPick: (s: AddressSuggestion) => void
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}) {
  const tr = useT()
  const listId = useId()
  const [items, setItems] = useState<AddressSuggestion[]>([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [active, setActive] = useState(-1)
  const [failed, setFailed] = useState(false)
  const seq = useRef(0)
  const typed = useRef(false)
  const wrap = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!typed.current) return // pas de recherche pour une valeur posée par le programme (reprise de brouillon, choix)
    if (value.trim().length < 3) { setItems([]); setOpen(false); return }
    const mine = ++seq.current
    const timer = setTimeout(async () => {
      setBusy(true)
      setFailed(false)
      try {
        const url = `/api/addresses/search?query=${encodeURIComponent(value.trim())}${city ? `&city=${encodeURIComponent(city)}` : ''}`
        // Adresses déjà connues du Core ET lieux de Yowyob Location & Maps : l'une des deux sources peut échouer
        // (permission, quota, panne) sans empêcher l'autre de répondre.
        const [saved, places] = await Promise.allSettled([
          apiClient.get(url, { headers: { Accept: 'application/json' } }),
          // Propositions pendant la frappe (places/autocomplete) ; si elles ne donnent rien, recherche complète (places/search).
          autocompletePlaces(value, near).then((p) => (p.length ? p : searchPlaces(value, near))),
        ])
        if (mine !== seq.current) return
        if (saved.status === 'rejected' && places.status === 'rejected') throw saved.reason
        const local = saved.status === 'fulfilled' ? normalizeAddressSearch(saved.value.data) : []
        const placed = places.status === 'fulfilled'
          ? places.value.map((p) => fromPlace(p, city)).filter((s): s is AddressSuggestion => s !== null)
          : []
        setItems(mergeSuggestions(local, placed))
        setOpen(true)
        setActive(-1)
      } catch {
        if (mine !== seq.current) return
        setItems([])
        setFailed(true)
      } finally {
        if (mine === seq.current) setBusy(false)
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [value, city, near?.lat, near?.lon])

  useEffect(() => {
    const away = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [])

  /** Entrée sans choix : recherche complète tout de suite (places/search). */
  const searchNow = async () => {
    const mine = ++seq.current
    setBusy(true)
    setFailed(false)
    try {
      const found = (await searchPlaces(value, near)).map((p) => fromPlace(p, city)).filter((s): s is AddressSuggestion => s !== null)
      if (mine !== seq.current) return
      setItems(found.slice(0, 8))
      setOpen(true)
      setActive(-1)
    } catch {
      if (mine !== seq.current) return
      setItems([])
      setFailed(true)
    } finally {
      if (mine === seq.current) setBusy(false)
    }
  }

  /** Champ vide qu'on active, position connue : lieux autour (places/nearby). */
  const showNearby = async () => {
    if (value.trim() || !near) return
    const mine = ++seq.current
    try {
      const found = (await nearbyPlaces(near.lat, near.lon)).map((p) => fromPlace(p, city)).filter((s): s is AddressSuggestion => s !== null)
      if (mine !== seq.current) return
      setItems(found.slice(0, 8))
      setOpen(found.length > 0)
      setActive(-1)
    } catch { /* facultatif : pas d'erreur affichée */ }
  }

  const pick = (s: AddressSuggestion) => {
    typed.current = false
    setOpen(false)
    setItems([])
    onPick(s)
  }

  return (
    <div ref={wrap} className="relative">
      <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
      <Input
        id={id}
        role="combobox"
        aria-expanded={open && items.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        className="pl-9"
        value={value}
        placeholder={tr('send.place.street_placeholder')}
        onChange={(e) => { typed.current = true; onType(e.target.value) }}
        onFocus={() => void showNearby()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
          else if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % items.length) }
          else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); setActive((a) => (a <= 0 ? items.length - 1 : a - 1)) }
          else if (e.key === 'Enter' && open && active >= 0) { e.preventDefault(); pick(items[active]) }
          else if (e.key === 'Enter' && value.trim().length >= 3) { e.preventDefault(); void searchNow() }
        }}
      />
      {busy && <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-faint" aria-hidden />}
      {open && items.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-line bg-panel py-1 shadow-[0_12px_32px_-12px_rgb(var(--scrim)/0.4)]">
          {items.map((s, i) => (
            <li key={s.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(s)}
                className={cn('flex w-full flex-col px-3 py-2 text-left text-[13.5px] hover:bg-sunken', i === active && 'bg-sunken')}
              >
                <span className="text-ink">{s.street || s.city}</span>
                <span className="text-[12px] text-mute">{[s.district, s.city, s.country].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {failed && <p className="mt-1 text-[12px] text-mute">{tr('send.place.search_unavailable')}</p>}
    </div>
  )
}
