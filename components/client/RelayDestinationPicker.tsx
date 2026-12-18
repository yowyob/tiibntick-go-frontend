'use client'

import { MapPin } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Field, NativeSelect } from '@/components/ui/field'
import { useT } from '@/context/I18nContext'
import { type RelayChoice, hasRoom, listRelayChoices } from '@/services/relayDirectoryService'

/** Choix facultatif d'un point relais comme destination du colis (le livreur l'y dépose). Rien n'est affiché sans relais. */
export function RelayDestinationPicker({ value, onChange }: { value?: string; onChange: (id: string | undefined) => void }) {
  const t = useT()
  const [relays, setRelays] = useState<RelayChoice[]>([])

  useEffect(() => {
    let cancelled = false
    listRelayChoices().then((r) => { if (!cancelled) setRelays(r) }).catch(() => { if (!cancelled) setRelays([]) })
    return () => { cancelled = true }
  }, [])

  if (relays.length === 0) return null
  return (
    <Field label={<span className="inline-flex items-center gap-1.5"><MapPin size={14} aria-hidden />{t('client.relaypicker.title')}</span>} hint={t('client.relaypicker.help')}>
      <NativeSelect value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">{t('client.relaypicker.none')}</option>
        {relays.map((r) => (
          <option key={r.id} value={r.id} disabled={!hasRoom(r)}>
            {r.name}{r.address ? ` — ${r.address}` : ''}{hasRoom(r) ? '' : ` (${t('client.relaypicker.full')})`}
          </option>
        ))}
      </NativeSelect>
    </Field>
  )
}
