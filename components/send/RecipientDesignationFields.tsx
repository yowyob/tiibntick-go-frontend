'use client'

import { Check } from 'lucide-react'

import { RecipientAccountPicker } from '@/components/send/RecipientAccountPicker'
import { Field, NativeSelect } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/context/I18nContext'
import {
  GIFT_MESSAGE_MAX,
  MODE_TRAITS,
  RECIPIENT_LANGUAGES,
  RECIPIENT_MODES,
  nowAsLocalInput,
  type RecipientContact,
  type RecipientDesignation,
  type RecipientLanguage,
} from '@/lib/recipient'
import { dialCodeOf } from '@/lib/send/model'
import type { FieldErrors } from '@/lib/send/payload'
import { cn } from '@/lib/utils'

/**
 * Qui reçoit le colis : le mode (six situations), puis seulement les champs que ce mode garde — recherche de compte,
 * identité, e-mail / téléphone, message cadeau, date de révélation, langue des messages. Les erreurs arrivent par clé
 * (`<prefix>.mode`, `.account`, `.firstName`, `.contact`, `.phone`, `.email`, `.revealAt`, `.giftMessage`).
 */
export function RecipientDesignationFields({
  designation, onDesignation, contact, onContact, country, errors, prefix = 'recipient',
}: {
  designation: RecipientDesignation
  onDesignation: (d: RecipientDesignation) => void
  contact: RecipientContact
  onContact: (c: RecipientContact) => void
  /** Pays de l'adresse du destinataire : donne l'indicatif ajouté à un numéro sans indicatif. */
  country: string
  errors: FieldErrors
  prefix?: string
}) {
  const t = useT()
  const err = (k: string) => (errors[`${prefix}.${k}`] ? t(`send.errors.${errors[`${prefix}.${k}`]}`) : undefined)
  const setD = (patch: Partial<RecipientDesignation>) => onDesignation({ ...designation, ...patch })
  const setC = (patch: Partial<RecipientContact>) => onContact({ ...contact, ...patch })
  const traits = designation.mode ? MODE_TRAITS[designation.mode] : null

  return (
    <div className="space-y-5" data-testid="recipient-designation">
      <fieldset className="space-y-2">
        <legend className="text-[13px] font-medium text-ink">{t('recipient.mode.legend')}<span className="ml-0.5 text-bad" aria-hidden>*</span></legend>
        <div role="radiogroup" aria-label={t('recipient.mode.legend')} aria-invalid={errors[`${prefix}.mode`] ? true : undefined} className="grid gap-2 sm:grid-cols-2">
          {RECIPIENT_MODES.map((id) => {
            const on = designation.mode === id
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                data-testid={`recipient-mode-${id}`}
                onClick={() => setD({ mode: id })}
                className={cn('flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors', on ? 'border-accent bg-accent-soft/60' : 'border-line bg-panel hover:bg-sunken')}
              >
                <span className={cn('mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border', on ? 'border-accent bg-accent-strong text-accent-ink' : 'border-line')} aria-hidden>
                  {on && <Check size={11} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-medium text-ink">{t(`recipient.mode.${id.toLowerCase()}.title`)}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-mute">{t(`recipient.mode.${id.toLowerCase()}.text`)}</span>
                </span>
              </button>
            )
          })}
        </div>
        {errors[`${prefix}.mode`] && <p role="alert" className="text-[12.5px] text-bad">{err('mode')}</p>}
      </fieldset>

      {traits && (
        <div className="space-y-4">
          {designation.mode && <p className="rounded-lg bg-sunken/60 px-3 py-2 text-[12.5px] leading-relaxed text-mute" data-testid="recipient-mode-code-note">{t(`recipient.mode.${designation.mode.toLowerCase()}.code`)}</p>}

          {traits.account && (
            <RecipientAccountPicker value={designation.account} onChange={(account) => setD({ account })} country={country} error={err('account')} />
          )}

          {traits.names !== 'none' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('send.party.first_name')} required={traits.names === 'required'} error={err('firstName')}>
                <Input autoComplete="off" value={contact.firstName} onChange={(e) => setC({ firstName: e.target.value })} />
              </Field>
              <Field label={t('send.party.last_name')} required={traits.names === 'required'} error={err('lastName')}>
                <Input autoComplete="off" value={contact.lastName} onChange={(e) => setC({ lastName: e.target.value })} />
              </Field>
            </div>
          )}

          {traits.contacts !== 'none' && (
            <div className="space-y-2">
              <p className="text-[12.5px] text-mute">{t(traits.contacts === 'one' ? 'recipient.contacts.one' : 'recipient.contacts.optional')}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('recipient.contacts.phone')} error={err('phone')} hint={t('send.party.phone_hint', { dial: dialCodeOf(country) })}>
                  <Input type="tel" inputMode="tel" autoComplete="off" value={contact.phone} onChange={(e) => setC({ phone: e.target.value })} placeholder={`${dialCodeOf(country)} …`} />
                </Field>
                <Field label={t('recipient.contacts.email')} error={err('email')}>
                  <Input type="email" inputMode="email" autoComplete="off" value={contact.email} onChange={(e) => setC({ email: e.target.value })} />
                </Field>
              </div>
              {errors[`${prefix}.contact`] && <p role="alert" className="text-[12.5px] text-bad">{err('contact')}</p>}
            </div>
          )}

          {traits.gift && (
            <div className="space-y-4">
              <Field label={t('recipient.gift.message')} error={err('giftMessage')} hint={t('recipient.gift.message_hint', { max: GIFT_MESSAGE_MAX, left: GIFT_MESSAGE_MAX - designation.giftMessage.length })}>
                <Textarea rows={3} value={designation.giftMessage} onChange={(e) => setD({ giftMessage: e.target.value })} data-testid="recipient-gift-message" />
              </Field>
              <Field label={t('recipient.gift.reveal')} error={err('revealAt')} hint={t('recipient.gift.reveal_hint')}>
                <Input type="datetime-local" min={nowAsLocalInput()} value={designation.revealAt} onChange={(e) => setD({ revealAt: e.target.value })} data-testid="recipient-reveal-at" />
              </Field>
            </div>
          )}

          {traits.language && (
            <Field label={t('recipient.language.label')} hint={t('recipient.language.hint')}>
              <NativeSelect value={designation.language} onChange={(e) => setD({ language: e.target.value as RecipientLanguage })} data-testid="recipient-language">
                {RECIPIENT_LANGUAGES.map((l) => <option key={l} value={l}>{t(`recipient.language.${l}`)}</option>)}
              </NativeSelect>
            </Field>
          )}
        </div>
      )}
    </div>
  )
}
