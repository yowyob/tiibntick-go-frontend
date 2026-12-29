'use client'

import { Check, Search, UserCheck, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useT } from '@/context/I18nContext'
import { errorText } from '@/lib/client/errors'
import { recipientErrorKey, searchQueryOf, type AccountSearchResult, type RecipientAccount } from '@/lib/recipient'
import { searchRecipientAccount } from '@/services/recipientService'

/**
 * Choisir le compte TiiBnTick du destinataire : on tape son e-mail ou son numéro EXACT, le Core répond par un nom abrégé
 * (« Awa M. »), jamais un contact. La recherche est une lecture : un échec se reprend avec « Rechercher », jamais en boucle.
 */
export function RecipientAccountPicker({
  value, onChange, country, error,
}: {
  value: RecipientAccount | null
  onChange: (a: RecipientAccount | null) => void
  country: string
  error?: string
}) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(undefined)
  const [result, setResult] = useState<AccountSearchResult | null>(null)
  const [typedWrong, setTypedWrong] = useState(false)
  const seq = useRef(0)
  const resultId = useId()

  const run = async () => {
    const q = searchQueryOf(query, country)
    setResult(null)
    setFailure(undefined)
    if (!q) { setTypedWrong(true); return }
    setTypedWrong(false)
    const mine = ++seq.current
    setBusy(true)
    try {
      const found = await searchRecipientAccount(q)
      if (mine === seq.current) setResult(found)
    } catch (e) {
      if (mine === seq.current) setFailure(e)
    } finally {
      if (mine === seq.current) setBusy(false)
    }
  }

  if (value) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/50 bg-accent-soft/50 px-3 py-2.5" data-testid="recipient-account-chosen">
        <p className="flex items-center gap-2 text-[14px] text-ink">
          <UserCheck size={16} className="text-accent-strong" aria-hidden />
          <span className="sr-only">{t('recipient.account.chosen')} : </span>
          <span className="font-medium">{value.displayName || t('recipient.account.unnamed')}</span>
        </p>
        <Button type="button" size="sm" variant="outline" onClick={() => { onChange(null); setResult(null) }}>
          <X />{t('recipient.account.change')}
        </Button>
      </div>
    )
  }

  const failureKey = failure !== undefined ? recipientErrorKey(failure) : null
  return (
    <div className="space-y-2">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run() }}>
        <Field
          label={t('recipient.account.search_label')}
          required
          error={error ?? (typedWrong ? t('recipient.account.search_invalid') : undefined)}
          hint={t('recipient.account.search_hint')}
          className="min-w-[14rem] flex-1"
        >
          <Input value={query} onChange={(e) => { setQuery(e.target.value); setResult(null); setTypedWrong(false) }} inputMode="email" autoComplete="off" aria-describedby={resultId} data-testid="recipient-account-query" />
        </Field>
        <Button type="submit" variant="outline" loading={busy} disabled={!query.trim()} data-testid="recipient-account-search">
          {!busy && <Search />}{t('recipient.account.search')}
        </Button>
      </form>

      <div id={resultId} aria-live="polite">
        {failure !== undefined && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-bad/25 bg-bad/[0.05] px-3 py-2 text-[13px]" data-testid="recipient-account-failure">
            <span className="min-w-0 flex-1 text-ink">{failureKey ? t(failureKey) : errorText(failure, t('recipient.err.generic'))}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void run()} loading={busy}>{t('ui.states.error.retry')}</Button>
          </div>
        )}
        {result && !result.found && <p className="text-[13px] text-mute" data-testid="recipient-account-none">{t('recipient.account.none')}</p>}
        {result && result.found && result.you && <p className="text-[13px] text-warn" data-testid="recipient-account-you">{t('recipient.account.you')}</p>}
        {result && result.found && !result.you && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-panel px-3 py-2.5" data-testid="recipient-account-found">
            <p className="text-[14px] text-ink">
              <span className="font-medium">{result.account.displayName || t('recipient.account.unnamed')}</span>
              <span className="ml-2 text-[12.5px] text-mute">{t('recipient.account.found')}</span>
            </p>
            <Button type="button" size="sm" onClick={() => { onChange(result.account); setResult(null) }} data-testid="recipient-account-pick">
              <Check />{t('recipient.account.pick')}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
