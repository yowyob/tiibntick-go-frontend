'use client'

import { Field, NativeSelect } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useT } from '@/context/I18nContext'
import { CENTRAL_AFRICA_COUNTRIES, COUNTRIES_LIST, mapCountryNameToKey, mapRegionNameToKey } from '@/lib/centralAfricaData'
import type { FieldErrors } from '@/lib/send/payload'
import type { PlaceDraft } from '@/lib/send/model'
import { StreetSearch } from './StreetSearch'

/** Pays → région → ville, puis rue (avec propositions) et repère. `prefix` : nom du champ pour les erreurs. */
export function PlaceFields({ place, onChange, errors, prefix, near }: { place: PlaceDraft; onChange: (p: PlaceDraft) => void; errors: FieldErrors; prefix: string; near?: { lat: number; lon: number } }) {
  const tr = useT()
  const country = CENTRAL_AFRICA_COUNTRIES[place.country] ?? CENTRAL_AFRICA_COUNTRIES.cameroun
  const regions = Object.entries(country.regions)
  const cities = country.regions[place.region]?.cities ?? []
  const err = (k: string) => (errors[`${prefix}.${k}`] ? tr(`send.errors.${errors[`${prefix}.${k}`]}`) : undefined)

  const setCountry = (key: string) => {
    const c = CENTRAL_AFRICA_COUNTRIES[key]
    if (!c) return
    onChange({ ...place, country: key, region: c.defaultRegion, city: c.defaultCity, district: '', latitude: undefined, longitude: undefined })
  }
  const setRegion = (key: string) => {
    const r = country.regions[key]
    onChange({ ...place, region: key, city: r?.cities[0] ?? '', district: '', latitude: undefined, longitude: undefined })
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={tr('send.place.country')}>
        <NativeSelect value={place.country} onChange={(e) => setCountry(e.target.value)}>
          {COUNTRIES_LIST.map((c) => (
            <option key={c.key} value={c.key}>{c.flag} {c.name}</option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={tr('send.place.region')}>
        <NativeSelect value={place.region} onChange={(e) => setRegion(e.target.value)}>
          {regions.map(([key, r]) => (
            <option key={key} value={key}>{r.name}</option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={tr('send.place.city')} required error={err('city')}>
        <NativeSelect value={place.city} onChange={(e) => onChange({ ...place, city: e.target.value, latitude: undefined, longitude: undefined })}>
          {!cities.includes(place.city) && place.city && <option value={place.city}>{place.city}</option>}
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={tr('send.place.landmark')} hint={tr('send.place.landmark_hint')}>
        <Input value={place.landmark} onChange={(e) => onChange({ ...place, landmark: e.target.value })} />
      </Field>
      <Field label={tr('send.place.street')} required error={err('street')} className="sm:col-span-2" hint={tr('send.place.street_hint')}>
        <StreetSearch
          value={place.street}
          city={place.city}
          near={Number.isFinite(place.latitude) && Number.isFinite(place.longitude) ? { lat: place.latitude as number, lon: place.longitude as number } : near}
          onType={(street) => onChange({ ...place, street, latitude: undefined, longitude: undefined })}
          onPick={(s) => {
            // La proposition peut venir d'une autre ville / région : on suit ce que le Core a trouvé.
            const key = mapCountryNameToKey(s.country) || place.country
            const region = mapRegionNameToKey(key, s.district) || (key === place.country ? place.region : CENTRAL_AFRICA_COUNTRIES[key]?.defaultRegion ?? place.region)
            onChange({ ...place, country: key, region, city: s.city || place.city, district: s.district || '', street: s.street || place.street, latitude: s.latitude, longitude: s.longitude })
          }}
        />
      </Field>
    </div>
  )
}
