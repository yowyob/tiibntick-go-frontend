'use client'

import { TrackLink } from '@/components/ui/track-link'
import { CheckCircle2, Download, ExternalLink, ListChecks, Loader2, Plus } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { Button, buttonVariants } from '@/components/ui/button'
import { CopyCode } from '@/components/ui/copy-code'
import { Notice, Panel } from '@/components/ui/layout'
import { useT } from '@/context/I18nContext'
import type { SendDraft } from '@/lib/send/model'
import type { SendResult } from '@/lib/send/submit'
import { waybillData } from '@/lib/send/waybill'
import { cn } from '@/lib/utils'
import { appLocale } from '@/lib/formatDate'

/**
 * Réponse à l'envoi : ce qui a été fait, sur quoi (le code de suivi du Core, copiable), et la suite selon le mode.
 * Si le Core n'a pas (encore) donné de code, on le dit : jamais de code fabriqué côté navigateur.
 */
export function SuccessScreen({ result, draft, onAnother }: { result: SendResult; draft: SendDraft; onAnother: () => void }) {
  const tr = useT()
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfError, setPdfError] = useState(false)
  const price = result.price?.totalPrice

  async function waybill() {
    if (!result.trackingCode) return
    setPdfBusy(true)
    setPdfError(false)
    try {
      const { pdfService } = await import('@/services/pdfService')
      await pdfService.generateBordereauPDF(waybillData(draft, result), result.trackingCode, price ?? 0, 0, draft.payment)
    } catch {
      setPdfError(true)
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <div className="space-y-6" data-testid="send-success">
      <div role="status" className="pop flex items-start gap-3 rounded-xl border border-ok/25 bg-ok/[0.06] px-5 py-4">
        <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-ok" aria-hidden />
        <div>
          <h2 className="font-serif text-[26px] leading-tight text-ink">{tr(`send.success.${result.mode}.title`)}</h2>
          <p className="mt-1 text-[14px] text-mute">{tr(`send.success.${result.mode}.text`, { designation: draft.parcel.designation })}</p>
        </div>
      </div>

      <Panel>
        {result.trackingCode ? (
          <div className="space-y-3">
            <CopyCode value={result.trackingCode} what={tr('send.success.tracking_what')} label={tr('send.success.tracking')} size="lg" />
            <p className="text-[13px] text-mute">{tr('send.success.tracking_help')}</p>
            <TrackLink code={result.trackingCode} />
          </div>
        ) : (
          <Notice tone="info" title={tr('send.success.no_code_title')}>
            {tr('send.success.no_code_text')}
            {result.announcementId && (
              <span className="mt-2 block"><CopyCode value={result.announcementId} what={tr('send.success.reference_what')} label={tr('send.success.reference')} size="sm" /></span>
            )}
          </Notice>
        )}
        {price != null && (
          <p className="mt-4 border-t border-hair pt-3 text-[13.5px] text-mute">
            {tr('send.success.price', { amount: new Intl.NumberFormat(appLocale()).format(price), currency: result.price?.currency || 'XAF' })}
          </p>
        )}
      </Panel>

      <Panel title={tr('send.success.next_title')}>
        <ol className="space-y-2 text-[13.5px] text-mute">
          {[1, 2, 3].map((n) => (
            <li key={n} className="flex gap-3"><span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-line text-[11px] tnum text-ink">{n}</span>{tr(`send.success.${result.mode}.next${n}`)}</li>
          ))}
        </ol>
      </Panel>

      <div className="flex flex-wrap gap-2">
        <Link href="/user?tab=missions" className={cn(buttonVariants({ variant: 'default', size: 'lg' }))}>
          <ListChecks />
          {tr('send.success.see_announcements')}
        </Link>
        {result.announcementId && (
          <Link href={`/delivery/${result.announcementId}/tracking`} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}>
            <ExternalLink />
            {tr('send.success.follow')}
          </Link>
        )}
        {result.trackingCode && (
          <Button type="button" variant="outline" size="lg" onClick={waybill} disabled={pdfBusy}>
            {pdfBusy ? <Loader2 className="animate-spin" /> : <Download />}
            {tr('send.success.waybill')}
          </Button>
        )}
        <Button type="button" variant="ghost" size="lg" onClick={onAnother}>
          <Plus />
          {tr('send.success.another')}
        </Button>
      </div>
      {pdfError && <p role="alert" className="text-[12.5px] text-bad">{tr('send.success.waybill_failed')}</p>}
    </div>
  )
}
