'use client'

import { ContactPicker } from '@/components/send/ContactPicker'
import { PlaceFields } from '@/components/send/PlaceFields'
import { RecipientDesignationFields } from '@/components/send/RecipientDesignationFields'
import { useT } from '@/context/I18nContext'
import { MODE_TRAITS } from '@/lib/recipient'
import type { SendDraft } from '@/lib/send/model'
import type { FieldErrors } from '@/lib/send/payload'
import { contactOf } from '@/lib/send/validation'
import type { ContactDTO } from '@/services/contactsService'

/**
 * Étape « destinataire » d'un envoi Go : d'abord QUI reçoit (mode, compte, contacts, message cadeau, langue), puis OÙ le colis
 * doit arriver. Les champs affichés sont ceux que le mode garde.
 */
export function RecipientStep({
  draft, onChange, errors, clientId, near,
}: {
  draft: SendDraft
  onChange: (patch: Partial<SendDraft>) => void
  errors: FieldErrors
  clientId?: string
  near?: { lat: number; lon: number }
}) {
  const t = useT()
  const traits = draft.designation.mode ? MODE_TRAITS[draft.designation.mode] : null
  const r = draft.recipient
  const fromContact = (c: ContactDTO) => onChange({ recipient: { ...r, firstName: c.firstName, lastName: c.lastName, phone: c.phone ?? '', email: c.email ?? '' } })

  return (
    <div className="space-y-8">
      {traits && traits.names !== 'none' && clientId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hair bg-sunken/60 px-3 py-2">
          <p className="text-[13px] text-mute">{t('send.contacts.hint')}</p>
          <ContactPicker clientId={clientId} onPick={fromContact} />
        </div>
      )}

      <RecipientDesignationFields
        designation={draft.designation}
        onDesignation={(designation) => onChange({ designation })}
        contact={contactOf(r)}
        onContact={(c) => onChange({ recipient: { ...r, ...c } })}
        country={r.place.country}
        errors={errors}
      />

      {draft.designation.mode && (
        <section className="space-y-3" aria-labelledby="recipient-place-title">
          <div>
            <h3 id="recipient-place-title" className="text-[14px] font-semibold text-ink">{t('recipient.place.title')}</h3>
            <p className="text-[12.5px] text-mute">{t(draft.designation.mode === 'SELF' ? 'recipient.place.hint_self' : 'recipient.place.hint')}</p>
          </div>
          <PlaceFields place={r.place} onChange={(place) => onChange({ recipient: { ...r, place } })} errors={errors} prefix="recipient.place" near={near} />
        </section>
      )}
    </div>
  )
}
