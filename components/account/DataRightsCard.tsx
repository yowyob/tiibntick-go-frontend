'use client'

import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useT } from '@/context/I18nContext'
import { askDataRequest, downloadMyExport, listMyDataRequests, type DataRequest, type DataRequestKind } from '@/services/accountService'

/** Mes données : demander l'export ou l'effacement, suivre la décision, télécharger l'export accepté. */
export function DataRightsCard() {
  const t = useT()
  const [items, setItems] = useState<DataRequest[] | null>(null)
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState('')
  const [confirmErase, setConfirmErase] = useState(false)

  const load = useCallback(async () => {
    try { setItems(await listMyDataRequests()); setError('') } catch { setItems([]); setError(t('account.data.error')) }
  }, [t])
  useEffect(() => { void load() }, [load])

  const pending = (kind: DataRequestKind) => items?.some((r) => r.kind === kind && r.status === 'PENDING') ?? false

  const ask = async (kind: DataRequestKind) => {
    setBusy(kind); setError('')
    try { await askDataRequest(kind); setConfirmErase(false); await load() }
    catch (e: any) { setError(e?.response?.status === 409 ? t('account.data.already') : t('account.data.error')) }
    finally { setBusy(undefined) }
  }

  const download = async (id: string) => {
    setBusy(id); setError('')
    try {
      const text = await downloadMyExport(id)
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      const a = document.createElement('a'); a.href = url; a.download = `mes-donnees-${id.slice(0, 8)}.json`; a.click(); URL.revokeObjectURL(url)
    } catch { setError(t('account.data.error')) } finally { setBusy(undefined) }
  }

  return (
    <section className="rounded-2xl border border-line bg-card p-5" aria-labelledby="data-rights-title">
      <h2 id="data-rights-title" className="text-base font-semibold text-ink">{t('account.data.title')}</h2>
      <p className="mt-1 text-sm text-ink-mute">{t('account.data.intro')}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="outline" loading={busy === 'EXPORT'} disabled={pending('EXPORT')} onClick={() => ask('EXPORT')}>{t('account.data.ask_export')}</Button>
        {confirmErase ? (
          <>
            <Button variant="destructive" loading={busy === 'ERASURE'} disabled={pending('ERASURE')} onClick={() => ask('ERASURE')}>{t('account.data.confirm_erase')}</Button>
            <Button variant="ghost" onClick={() => setConfirmErase(false)}>{t('account.close')}</Button>
          </>
        ) : (
          <Button variant="outline" disabled={pending('ERASURE')} onClick={() => setConfirmErase(true)}>{t('account.data.ask_erase')}</Button>
        )}
      </div>
      {confirmErase && <p role="alert" className="mt-2 text-sm text-ink-mute">{t('account.data.erase_warning')}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      <ul className="mt-4 space-y-2">
        {(items ?? []).map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
            <span>
              {t(`account.data.kind_${r.kind}`)} · {t(`account.data.status_${r.overdue && r.status === 'PENDING' ? 'OVERDUE' : r.status}`)}
              {r.status === 'REJECTED' && r.decisionNote ? ` — ${r.decisionNote}` : ''}
            </span>
            {r.kind === 'EXPORT' && r.status === 'COMPLETED' && (
              <Button size="sm" variant="outline" loading={busy === r.id} onClick={() => download(r.id)}>{t('account.data.download')}</Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
