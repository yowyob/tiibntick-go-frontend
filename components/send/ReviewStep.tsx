'use client'

import { Loader2, Pencil, Route as RouteIcon, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

import { RelayDestinationPicker } from '@/components/client/RelayDestinationPicker'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Notice, Panel } from '@/components/ui/layout'
import { Tag } from '@/components/ui/status'
import { useT } from '@/context/I18nContext'
import { errorStatus, errorText } from '@/lib/client/errors'
import { countryName, regionName, type PaymentChoice, type PlaceDraft, type SendDraft, type StepId } from '@/lib/send/model'
import { MODE_TRAITS, isRecipientCode, recipientCodeKey, revealAtToIso } from '@/lib/recipient'
import { normalizePhone, type FieldErrors, type RouteEstimate } from '@/lib/send/payload'
import { cn } from '@/lib/utils'
import { SignaturePad } from './SignaturePad'

const PAYMENTS: PaymentChoice[] = ['cash', 'mobile', 'recipient']
const place = (p: PlaceDraft) => [p.street, p.district, p.city, regionName(p.country, p.region), countryName(p.country)].filter(Boolean).join(', ')

function Row({ label, children, onEdit }: { label: ReactNode; children: ReactNode; onEdit?: () => void }) {
  const tr = useT()
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-faint">{label}</p>
        <div className="mt-1 text-[14px] text-ink">{children}</div>
      </div>
      {onEdit && (
        <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
          <Pencil />
          {tr('send.review.edit')}
        </Button>
      )}
    </div>
  )
}

export function ReviewStep({
  draft, onChange, route, errors, onEdit, submitting, submitError, onSubmit,
}: {
  draft: SendDraft
  onChange: (patch: Partial<SendDraft>) => void
  route: RouteEstimate | null | 'loading'
  errors: FieldErrors
  onEdit: (s: StepId) => void
  submitting: boolean
  submitError: unknown
  onSubmit: () => void
}) {
  const tr = useT()
  const s = draft.sender
  const r = draft.recipient
  const p = draft.parcel
  const missing = Object.keys(errors)
  const stepOf = (key: string): StepId => (key.startsWith('sender') ? 'sender' : key.startsWith('recipient') ? 'recipient' : key === 'mode' ? 'mode' : 'parcel')
  const coded = submitError !== undefined ? recipientCodeKey(submitError) : null
  const uncertain = submitError !== undefined && (errorStatus(submitError) === 0 || (errorStatus(submitError) ?? 0) >= 500)

  return (
    <div className="space-y-6">
      {missing.length > 0 && (
        <Notice tone="warn" title={tr('send.review.missing_title')}>
          <ul className="mt-1 flex flex-wrap gap-2">
            {[...new Set(missing.map(stepOf))].map((st) => (
              <li key={st}>
                <Button type="button" variant="outline" size="sm" onClick={() => onEdit(st)}>{tr('send.review.fix', { step: tr(`send.steps.${st}`) })}</Button>
              </li>
            ))}
          </ul>
        </Notice>
      )}

      <Panel flush>
        <div className="divide-y divide-hair px-5">
          <Row label={tr('send.review.mode')} onEdit={() => onEdit('mode')}>
            <span className="inline-flex items-center gap-2">
              <Tag tone="info">{draft.mode ? tr(`send.mode.${draft.mode}.tag`) : '—'}</Tag>
              <span className="text-mute">{draft.mode ? tr(`send.mode.${draft.mode}.short`) : ''}</span>
            </span>
          </Row>
          <Row label={tr('send.steps.sender')} onEdit={() => onEdit('sender')}>
            <p className="font-medium">{s.firstName} {s.lastName}</p>
            <p className="text-mute">{normalizePhone(s.phone, s.place.country) || '—'}</p>
            <p className="text-mute">{place(s.place)}</p>
          </Row>
          <Row label={tr('send.steps.recipient')} onEdit={() => onEdit('recipient')}>
            {draft.mode === 'go' && draft.designation.mode ? (
              <>
                <p className="font-medium" data-testid="review-recipient-mode">{tr(`recipient.mode.${draft.designation.mode.toLowerCase()}.title`)}</p>
                {draft.designation.mode === 'ACCOUNT' && draft.designation.account && <p className="text-mute">{draft.designation.account.displayName || tr('recipient.account.unnamed')}</p>}
                {MODE_TRAITS[draft.designation.mode].names !== 'none' && (r.firstName.trim() || r.lastName.trim()) && <p className="text-mute">{r.firstName} {r.lastName}</p>}
                {MODE_TRAITS[draft.designation.mode].contacts !== 'none' && (r.phone.trim() || r.email.trim()) && (
                  <p className="text-mute">{[r.phone.trim() && normalizePhone(r.phone, r.place.country), r.email.trim()].filter(Boolean).join(' · ')}</p>
                )}
                {MODE_TRAITS[draft.designation.mode].gift && revealAtToIso(draft.designation.revealAt) && <p className="text-mute">{tr('recipient.review.reveal', { when: revealAtToIso(draft.designation.revealAt) })}</p>}
                {MODE_TRAITS[draft.designation.mode].gift && draft.designation.giftMessage.trim() && <p className="text-mute">{tr('recipient.review.gift')}</p>}
                <p className="text-mute">{place(r.place)}</p>
              </>
            ) : (
              <>
                <p className="font-medium">{r.firstName} {r.lastName}</p>
                <p className="text-mute">{normalizePhone(r.phone, r.place.country) || '—'}</p>
                <p className="text-mute">{place(r.place)}</p>
              </>
            )}
          </Row>
          <Row label={tr('send.steps.parcel')} onEdit={() => onEdit('parcel')}>
            <p className="font-medium">{p.designation || '—'}</p>
            <p className="text-mute">
              {[p.weightKg && `${p.weightKg} kg`, p.lengthCm && p.widthCm && p.heightCm && `${p.lengthCm}×${p.widthCm}×${p.heightCm} cm`, p.fragile && tr('send.parcel.fragile'), p.perishable && tr('send.parcel.perishable')].filter(Boolean).join(' · ')}
            </p>
            {p.vehicles.length > 0 && <p className="text-mute">{p.vehicles.map((v) => tr(`send.vehicle.${v}`)).join(', ')}</p>}
          </Row>
          <Row label={tr('send.review.route')}>
            {route === 'loading' ? (
              <span className="inline-flex items-center gap-2 text-mute"><Loader2 size={14} className="animate-spin" aria-hidden />{tr('send.review.route_loading')}</span>
            ) : route ? (
              <span className="inline-flex items-center gap-2 tnum"><RouteIcon size={14} className="text-mute" aria-hidden />{tr('send.review.route_value', { km: route.distanceKm.toFixed(1), min: Math.round(route.durationMinutes) })}</span>
            ) : (
              <span className="text-mute">{tr('send.review.route_unknown')}</span>
            )}
          </Row>
        </div>
      </Panel>

      <RelayDestinationPicker value={draft.relayId} onChange={(relayId) => onChange({ relayId })} near={draft.recipient.place} />

      <fieldset className="space-y-2">
        <legend className="text-[13px] font-medium text-ink">{tr('send.payment.title')}</legend>
        <p className="text-[12.5px] text-mute">{draft.mode === 'go' ? tr('send.payment.hint_go') : tr('send.payment.hint_freelancer')}</p>
        <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
          {PAYMENTS.map((id) => {
            const on = draft.payment === id
            return (
              <button key={id} type="button" role="radio" aria-checked={on} onClick={() => onChange({ payment: id })} className={cn('rounded-lg border px-3 py-2.5 text-left text-[13.5px] transition-colors', on ? 'border-accent bg-accent-soft/60 font-medium text-ink' : 'border-line bg-panel text-mute hover:bg-sunken hover:text-ink')}>
                {tr(`send.payment.${id}`)}
              </button>
            )
          })}
        </div>
      </fieldset>

      <Field label={tr('send.signature.label')} hint={tr('send.signature.hint')}>
        <div><SignaturePad value={draft.signature} onChange={(signature) => onChange({ signature })} /></div>
      </Field>

      {submitError !== undefined && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-bad/25 bg-bad/[0.05] px-4 py-3.5">
          <TriangleAlert size={17} className="mt-0.5 shrink-0 text-bad" aria-hidden />
          <div className="min-w-0 text-[13.5px] leading-relaxed">
            <p className="font-medium text-ink">{tr('send.review.failed')}</p>
            <p className="mt-0.5 break-words text-mute" data-testid="review-submit-error">{coded ? tr(coded) : errorText(submitError, tr('send.review.failed_generic'))}</p>
            <p className="mt-1 text-mute">{uncertain ? tr('send.review.failed_uncertain') : tr('send.review.failed_kept')}</p>
            {isRecipientCode(submitError) && (
              <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => onEdit('recipient')}>{tr('recipient.review.fix')}</Button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hair pt-5">
        <p className="max-w-md text-[12.5px] text-mute">{draft.mode === 'go' ? tr('send.review.consequence_go') : tr('send.review.consequence_freelancer')}</p>
        <Button type="button" size="lg" onClick={onSubmit} loading={submitting} disabled={missing.length > 0}>
          {submitError !== undefined ? tr('send.review.retry') : tr('send.review.submit')}
        </Button>
      </div>
    </div>
  )
}
