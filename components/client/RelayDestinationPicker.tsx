'use client'

import { MapPin } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Field, NativeSelect } from '@/components/ui/field'
import { useT } from '@/context/I18nContext'
import { type RelayChoice, hasRoom, listRelayChoicesNear } from '@/services/relayDirectoryService'

/** Choix facultatif d'un point relais comme destination du colis (le livreur l'y dépose). Rien n'est affiché sans relais. */
/** `near` : la position du destinataire ; les relais sont alors proposés du plus proche au plus éloigné, avec la distance. */
export function RelayDestinationPicker({ value, onChange, near }: { value?: string; onChange: (id: string | undefined) => void; near?: { latitude?: number; longitude?: number } }) {
  const t = useT()
  const [relays, setRelays] = useState<RelayChoice[]>([])

  useEffect(() => {
    let cancelled = false
    listRelayChoicesNear(near).then((r) => { if (!cancelled) setRelays(r) }).catch(() => { if (!cancelled) setRelays([]) })
    return () => { cancelled = true }
  }, [near?.latitude, near?.longitude])

  if (relays.length === 0) return null
  const chosen = relays.find((r) => r.id === value)
  return (
    <div>
    <Field label={<span className="inline-flex items-center gap-1.5"><MapPin size={14} aria-hidden />{t('client.relaypicker.title')}</span>} hint={t('client.relaypicker.help')}>
      <NativeSelect value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">{t('client.relaypicker.none')}</option>
        {relays.map((r) => (
          <option key={r.id} value={r.id} disabled={!hasRoom(r)}>
            {r.name}{r.address ? ` — ${r.address}` : ''}{r.distanceKm != null ? ` · ${r.distanceKm < 1 ? `${Math.round(r.distanceKm * 1000)} m` : `${r.distanceKm.toFixed(1)} km`}` : ''}{hasRoom(r) ? '' : ` (${t('client.relaypicker.full')})`}
          </option>
        ))}
      </NativeSelect>
    </Field>
      {chosen?.photoUrls && chosen.photoUrls.length > 0 && (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1" aria-label={t('client.relaypicker.photos', { name: chosen.name })}>
          {chosen.photoUrls.map((url) => (
            <li key={url} className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={t('client.relaypicker.photo_alt', { name: chosen.name })} loading="lazy" className="h-20 w-28 rounded-lg border border-line object-cover" />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
