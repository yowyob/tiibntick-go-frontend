'use client'

import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useT } from '@/context/I18nContext'
import { dialCodeOf, type PartyDraft } from '@/lib/send/model'
import type { FieldErrors } from '@/lib/send/payload'
import type { ContactDTO } from '@/services/contactsService'
import { ContactPicker } from './ContactPicker'
import { PlaceFields } from './PlaceFields'

/** Une personne (expéditeur ou destinataire) : identité, téléphone, e-mail facultatif, adresse. */
export function PartyForm({
  value, onChange, errors, prefix, clientId, canPickContact, near, emailHint,
}: {
  value: PartyDraft
  onChange: (p: PartyDraft) => void
  errors: FieldErrors
  prefix: 'sender' | 'recipient'
  clientId?: string
  canPickContact?: boolean
  /** Position de l'autre partie : un champ « rue » vide propose les lieux proches. */
  near?: { lat: number; lon: number }
  /** Remplace l'aide du champ e-mail (ex. : le destinataire retrouve son colis avec l'adresse de son compte). */
  emailHint?: string
}) {
  const tr = useT()
  const err = (k: string) => (errors[`${prefix}.${k}`] ? tr(`send.errors.${errors[`${prefix}.${k}`]}`) : undefined)
  const set = (patch: Partial<PartyDraft>) => onChange({ ...value, ...patch })
  const fromContact = (c: ContactDTO) => set({ firstName: c.firstName, lastName: c.lastName, phone: c.phone ?? '', email: c.email ?? '' })

  return (
    <div className="space-y-6">
      {canPickContact && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hair bg-sunken/60 px-3 py-2">
          <p className="text-[13px] text-mute">{tr('send.contacts.hint')}</p>
          <ContactPicker clientId={clientId} onPick={fromContact} />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr('send.party.first_name')} required error={err('firstName')}>
          <Input autoComplete={prefix === 'sender' ? 'given-name' : 'off'} value={value.firstName} onChange={(e) => set({ firstName: e.target.value })} />
        </Field>
        <Field label={tr('send.party.last_name')} required error={err('lastName')}>
          <Input autoComplete={prefix === 'sender' ? 'family-name' : 'off'} value={value.lastName} onChange={(e) => set({ lastName: e.target.value })} />
        </Field>
        <Field label={tr('send.party.phone')} required error={err('phone')} hint={tr('send.party.phone_hint', { dial: dialCodeOf(value.place.country) })}>
          <Input type="tel" inputMode="tel" autoComplete={prefix === 'sender' ? 'tel' : 'off'} value={value.phone} onChange={(e) => set({ phone: e.target.value })} placeholder={`${dialCodeOf(value.place.country)} …`} />
        </Field>
        <Field label={tr('send.party.email')} error={err('email')} hint={emailHint ?? tr('send.party.email_hint')}>
          <Input type="email" inputMode="email" autoComplete={prefix === 'sender' ? 'email' : 'off'} value={value.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
      </div>
      <PlaceFields place={value.place} onChange={(place) => set({ place })} errors={errors} prefix={`${prefix}.place`} near={near} />
    </div>
  )
}
