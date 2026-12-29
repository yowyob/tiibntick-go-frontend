'use client'

import { History, RefreshCw } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'

import { CoreFailure } from '@/components/destination/CoreFailure'
import { RecipientDesignationFields } from '@/components/send/RecipientDesignationFields'
import { Button } from '@/components/ui/button'
import { CheckRow } from '@/components/ui/field'
import { EmptyState, Notice, Skeleton } from '@/components/ui/layout'
import { ErrorState, Loading } from '@/components/ui/states'
import { Tag } from '@/components/ui/status'
import { useI18n, useT } from '@/context/I18nContext'
import { useToast } from '@/hooks/use-toast'
import { useQuery } from '@/lib/client/use-query'
import { readSnapshot, type RecipientChangeLine } from '@/lib/placeChange'
import { designationFields, recipientErrorKey, validateDesignation, type RecipientContact, type RecipientDesignation } from '@/lib/recipient'
import { emptyDesignationDraft } from '@/lib/send/model'
import { changeRecipient, getRecipientChangeQuote, listRecipientChanges } from '@/services/recipientService'
import type { FieldErrors } from '@/lib/send/payload'

const NO_CONTACT: RecipientContact = { firstName: '', lastName: '', phone: '', email: '' }
/** Pays par défaut du numéro saisi (indicatif ajouté à un numéro sans indicatif) : un numéro d'ailleurs se tape avec son « + ». */
const DEFAULT_COUNTRY = 'cameroun'

function HistoryLine({ line }: { line: RecipientChangeLine }) {
  const t = useT()
  const before = readSnapshot(line.before)
  const after = readSnapshot(line.after)
  const label = (s: { mode: string | null; name: string | null }) => [s.mode ? t(`recipient.mode.${s.mode.toLowerCase()}.title`) : null, s.name].filter(Boolean).join(' · ')
  return (
    <li className="space-y-1 rounded-lg border border-line bg-panel px-3 py-2.5 text-[13px]" data-testid="recipient-history-line">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-ink">{t(line.kind === 'CONTACT' ? 'recipient.history.kind_person' : 'recipient.history.kind_place')}</span>
        {line.phase && <Tag tone={line.phase === 'AFTER_PICKUP' ? 'warn' : 'neutral'}>{t(`placechange.phase.${line.phase.toLowerCase()}`)}</Tag>}
        {line.at && <span className="text-mute">{t('recipient.history.at', { when: line.at })}</span>}
      </div>
      {line.kind === 'CONTACT' && (before.mode || after.mode) && <p className="text-mute">{t('recipient.history.from_to', { from: label(before) || '—', to: label(after) || '—' })}</p>}
      {line.feeAmount > 0 && (
        <p className="text-mute">{t('recipient.history.fee', { amount: line.feeAmount, currency: line.feeCurrency })} · {t(line.feeStatus === 'DUE' ? 'recipient.history.fee_due' : 'recipient.history.fee_settled')}</p>
      )}
    </li>
  )
}

/**
 * Changer le destinataire d'un besoin de livraison : prix du changement (gratuit avant la collecte, frais fixe après, à confirmer),
 * même formulaire que l'envoi, journal des changements. Le Core invalide l'ancien code et en émet un nouveau pour le nouveau destinataire.
 */
export function RecipientChangePanel({ needId, onChanged }: { needId: string; onChanged?: () => void }) {
  const t = useT()
  const { language } = useI18n()
  const { toast } = useToast()
  const quote = useQuery(() => getRecipientChangeQuote(needId), [needId])
  const history = useQuery(() => listRecipientChanges(needId), [needId])

  const [designation, setDesignation] = useState<RecipientDesignation>(() => emptyDesignationDraft(language))
  const [contact, setContact] = useState<RecipientContact>(NO_CONTACT)
  const [accepted, setAccepted] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(undefined)
  const [done, setDone] = useState<{ fee: number; currency: string } | null>(null)

  const errors: FieldErrors = useMemo(() => {
    const found = validateDesignation(designation, contact, DEFAULT_COUNTRY)
    return Object.fromEntries(Object.entries(found).map(([k, v]) => [`recipient.${k}`, v]))
  }, [designation, contact])
  const shown = attempted ? errors : {}

  const q = quote.data
  const feeDue = q?.supplementRequired === true

  const submit = useCallback(async () => {
    if (busy) return
    setAttempted(true)
    if (Object.keys(errors).length || !q) return
    if (feeDue && !accepted) return
    setBusy(true)
    setFailure(undefined)
    setDone(null)
    try {
      const out = await changeRecipient(needId, { ...designationFields(designation, contact, DEFAULT_COUNTRY), acceptSupplement: feeDue && accepted })
      setDone({ fee: out.feeAmount, currency: out.feeCurrency })
      toast({ title: t('recipient.change.done_title') })
      setDesignation(emptyDesignationDraft(language))
      setContact(NO_CONTACT)
      setAccepted(false)
      setAttempted(false)
      history.reload()
      onChanged?.()
    } catch (e) {
      // Pas de rejeu : les saisies restent, la personne lit le refus et décide. Un frais devenu exigible se relit.
      setFailure(e)
      if (recipientErrorKey(e) === 'recipient.err.supplement_not_accepted') quote.reload()
    } finally {
      setBusy(false)
    }
  }, [busy, errors, q, feeDue, accepted, needId, designation, contact, toast, t, language, history, onChanged, quote])

  return (
    <div className="space-y-5" data-testid="recipient-change-panel">
      <p className="text-[13px] leading-relaxed text-mute">{t('recipient.change.intro')}</p>

      {quote.data === undefined && quote.error === undefined && <Loading className="space-y-2"><Skeleton className="h-12 w-full" /></Loading>}
      {quote.data === undefined && quote.error !== undefined && (
        <CoreFailure error={quote.error} messageKey={recipientErrorKey(quote.error)} onRetry={quote.reload} retrying={quote.loading} testId="recipient-quote-failure" />
      )}
      {q && (
        <Notice tone={feeDue ? 'warn' : 'info'} title={t(feeDue ? 'recipient.change.fee_title' : 'recipient.change.free_title')}>
          <span data-testid="recipient-quote">{feeDue ? t('recipient.change.fee_text', { amount: q.feeAmount, currency: q.feeCurrency }) : t('recipient.change.free_text')}</span>
        </Notice>
      )}

      {q && (
        <>
          <RecipientDesignationFields designation={designation} onDesignation={setDesignation} contact={contact} onContact={setContact} country={DEFAULT_COUNTRY} errors={shown} />

          {feeDue && (
            <CheckRow checked={accepted} onChange={setAccepted} hint={t('recipient.change.accept_hint')}>
              <span data-testid="recipient-accept-fee">{t('recipient.change.accept', { amount: q.feeAmount, currency: q.feeCurrency })}</span>
            </CheckRow>
          )}

          {failure !== undefined && <CoreFailure error={failure} messageKey={recipientErrorKey(failure)} testId="recipient-change-failure" />}
          {done && (
            <Notice tone="ok" title={t('recipient.change.done_title')}>
              {done.fee > 0 ? t('recipient.change.done_fee', { amount: done.fee, currency: done.currency }) : t('recipient.change.done_text')}
            </Notice>
          )}

          <div className="flex justify-end">
            <Button type="button" onClick={() => void submit()} loading={busy} disabled={!designation.mode || (feeDue && !accepted)} data-testid="recipient-change-submit">
              {t('recipient.change.submit')}
            </Button>
          </div>
        </>
      )}

      <section aria-labelledby="recipient-history-title" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 id="recipient-history-title" className="flex items-center gap-2 text-[14px] font-semibold text-ink"><History size={15} aria-hidden />{t('recipient.history.title')}</h3>
          <Button type="button" size="sm" variant="ghost" onClick={history.reload} disabled={history.loading || history.revalidating} aria-label={t('admin.actualiser')}>
            <RefreshCw className={history.revalidating ? 'animate-spin' : ''} />
          </Button>
        </div>
        {history.data === undefined && history.error === undefined && <Loading className="space-y-2"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></Loading>}
        {history.data === undefined && history.error !== undefined && <ErrorState error={history.error} onRetry={history.reload} retrying={history.loading} />}
        {history.data && history.data.length === 0 && <EmptyState className="py-6" title={t('recipient.history.empty_title')}>{t('recipient.history.empty_text')}</EmptyState>}
        {history.data && history.data.length > 0 && (
          <ul className="space-y-2" data-testid="recipient-history">{history.data.map((l) => <HistoryLine key={l.id} line={l} />)}</ul>
        )}
      </section>
    </div>
  )
}
