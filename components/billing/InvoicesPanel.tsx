'use client'

import { translate, lazyValue } from '@/lib/i18n/global'
import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Ban, CheckCircle2, ExternalLink, FileText, Loader2, ReceiptText, RefreshCw, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import {
  Invoice, cancelInvoice, getInvoice, getInvoiceByNumber, getInvoicePdfUrl, issueCreditNote,
  listInvoicesByMission, listIssuedInvoices, listMyInvoices, markInvoicePaid,
} from '@/services/invoiceService'
import { InvoiceStatusBadge, fmtAmount, fmtDate } from './format'
import { PageHeader } from '@/components/ui/layout'

/**
 * - mine   : factures que l'utilisateur doit / a payées (client)
 * - issued : factures que l'utilisateur a émises (livreur)
 * - staff  : recherche par numéro ou mission + actions de gestion (annulation, avoir, paiement)
 */
export type InvoicesMode = 'mine' | 'issued' | 'staff'

const TITLE: Record<InvoicesMode, string> = lazyValue(() => ({ mine: 'Mes factures', issued: translate('billing.invoicespanel.factures_emises'), staff: translate('billing.invoicespanel.gestion_des_factures') }))
const EMPTY: Record<InvoicesMode, string> = lazyValue(() => ({
  mine: translate('billing.invoicespanel.aucune_facture_pour_le_moment'),
  issued: translate('billing.invoicespanel.aucune_facture_emise_pour_le'),
  staff: translate('billing.invoicespanel.cherchez_une_facture_par_son'),
}))

export function InvoicesPanel({ mode }: { mode: InvoicesMode }) {
  const tr = useT()
  const t = useT()
  const { toast } = useToast()
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(mode !== 'staff')
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Invoice | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (mode === 'staff') return
    setLoading(true)
    setError(null)
    try {
      setInvoices(mode === 'mine' ? await listMyInvoices() : await listIssuedInvoices())
    } catch (e) {
      setError(coreErrorMessage(e, tr('billing.invoicespanel.impossible_de_charger_les_factures')))
    } finally {
      setLoading(false)
    }
  }, [mode])

  useEffect(() => { void load() }, [load])

  const search = async () => {
    const q = query.trim()
    if (!q) return
    setLoading(true)
    setError(null)
    try {
      // Un numéro de facture commence par TNT- ; sinon c'est un identifiant de mission.
      setInvoices(q.toUpperCase().startsWith('TNT-') ? [await getInvoiceByNumber(q)] : await listInvoicesByMission(q))
    } catch (e: any) {
      setInvoices([])
      setError(e?.response?.status === 404 ? tr('billing.invoicespanel.aucune_facture_ne_correspond') : coreErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }

  const totals = useMemo(() => {
    const live = invoices.filter((i) => i.status !== 'CANCELLED')
    return { count: live.length, total: live.reduce((s, i) => s + i.total, 0), paid: live.filter((i) => i.status === 'PAID').reduce((s, i) => s + i.total, 0) }
  }, [invoices])

  const openPdf = async (inv: Invoice) => {
    setBusy(`pdf-${inv.id}`)
    try {
      const url = await getInvoicePdfUrl(inv.id)
      if (!url) throw new Error(tr('billing.invoicespanel.le_pdf_n_est_pas'))
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      toast({ title: tr('billing.invoicespanel.pdf_indisponible'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally { setBusy(null) }
  }

  const refresh = async (inv: Invoice) => {
    try {
      const fresh = await getInvoice(inv.id)
      setInvoices((list) => list.map((i) => (i.id === fresh.id ? fresh : i)))
      setSelected(fresh)
    } catch { /* la liste reste affichée */ }
  }

  const cancel = async (inv: Invoice) => {
    const reason = window.prompt(tr('billing.invoicespanel.motif_de_l_annulation'))
    if (!reason?.trim()) return
    setBusy(inv.id)
    try { await cancelInvoice(inv.id, reason.trim()); toast({ title: tr('billing.invoicespanel.facture_annulee') }); await refresh(inv) }
    catch (e) { toast({ title: tr('billing.invoicespanel.annulation_refusee'), description: coreErrorMessage(e), variant: 'destructive' }) }
    finally { setBusy(null) }
  }

  const creditNote = async (inv: Invoice) => {
    const reason = window.prompt('Motif de l\'avoir')
    if (!reason?.trim()) return
    setBusy(inv.id)
    try { await issueCreditNote(inv.id, reason.trim()); toast({ title: tr('billing.invoicespanel.avoir_emis') }); await refresh(inv) }
    catch (e) { toast({ title: tr('billing.invoicespanel.avoir_refuse'), description: coreErrorMessage(e), variant: 'destructive' }) }
    finally { setBusy(null) }
  }

  const markPaid = async (inv: Invoice) => {
    const ref = window.prompt(tr('billing.invoicespanel.reference_du_paiement'))
    if (!ref?.trim()) return
    setBusy(inv.id)
    try { await markInvoicePaid(inv.id, ref.trim()); toast({ title: tr('billing.invoicespanel.facture_marquee_payee') }); await refresh(inv) }
    catch (e) { toast({ title: tr('billing.admindslpanel.action_refusee'), description: coreErrorMessage(e), variant: 'destructive' }) }
    finally { setBusy(null) }
  }

  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader
        level={mode === 'issued' ? 2 : 1}
        title={TITLE[mode]}
        description={mode !== 'staff' && invoices.length > 0 ? t('billing.invoicespanel.facture_s_factures_payes', { count: totals.count, value: fmtAmount(totals.total), value2: fmtAmount(totals.paid) }) : undefined}
        actions={mode !== 'staff' ? <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}><RefreshCw />{t('admin.actualiser')}</Button> : undefined}
        className="mb-2"
      />

      {mode === 'staff' && (
        <div className="flex gap-2">
          <Input placeholder={t('billing.invoicespanel.n_de_facture_tnt_fact')} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void search()} />
          <Button onClick={() => void search()} disabled={loading || !query.trim()}><Search className="w-4 h-4 mr-1.5" />{t('expedition.emit_package.mapcomponent.chercher')}</Button>
        </div>
      )}

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground gap-2"><Loader2 className="w-5 h-5 animate-spin" /><span className="text-sm">{t('billing.admindslpanel.chargement')}</span></div>
      ) : invoices.length === 0 ? (
        !error && <p className="text-sm text-muted-foreground py-6 text-center">{EMPTY[mode]}</p>
      ) : (
        <div className="space-y-2">
          {invoices.map((inv) => (
            <Card key={inv.id} className="cursor-pointer hover:border-accent/40 transition-colors" onClick={() => setSelected(inv)}>
              <CardContent className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-sm flex items-center gap-2"><FileText className="w-4 h-4 text-muted-foreground" />{inv.number}<InvoiceStatusBadge status={inv.status} /></p>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(inv.issuedAt ?? inv.createdAt)}
                    {inv.issuerTradeName ? ` · ${inv.issuerTradeName}` : ''}
                    {inv.appliedTemplateName ? tr('billing.invoicespanel.modele', { appliedTemplateName: inv.appliedTemplateName }) : ''}
                  </p>
                </div>
                <p className="font-bold text-sm">{fmtAmount(inv.total, inv.currency)}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">{selected.number}<InvoiceStatusBadge status={selected.status} /></DialogTitle>
                <DialogDescription>
                  {selected.issuerTradeName ? tr('billing.invoicespanel.emise_par', { issuerTradeName: selected.issuerTradeName }) : ''}{t('billing.invoicespanel.le', { value: fmtDate(selected.issuedAt ?? selected.createdAt) })}
                  {selected.dueAt ? tr('billing.invoicespanel.echeance', { value: fmtDate(selected.dueAt) }) : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="rounded-lg border border-border divide-y divide-border">
                  {selected.lines.map((l, i) => (
                    <div key={i} className="px-3 py-2 flex justify-between gap-3">
                      <span>{l.description}{l.quantity !== 1 ? <span className="text-muted-foreground"> × {l.quantity}</span> : null}</span>
                      <span className="shrink-0">{fmtAmount(l.total, selected.currency)}</span>
                    </div>
                  ))}
                  {selected.surcharges.map((s, i) => (
                    <div key={`s${i}`} className="px-3 py-2 flex justify-between text-muted-foreground"><span>{s.label}</span><span>{fmtAmount(s.amount, selected.currency)}</span></div>
                  ))}
                  {selected.discounts.map((d, i) => (
                    <div key={`d${i}`} className="px-3 py-2 flex justify-between text-green-700"><span>{d.label}</span><span>-{fmtAmount(d.amount, selected.currency)}</span></div>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between"><span>{t('billing.invoicespanel.sous_total_ht')}</span><span>{fmtAmount(selected.subtotal, selected.currency)}</span></div>
                  <div className="flex justify-between"><span>{t('billing.invoicespanel.tva')}</span><span>{fmtAmount(selected.totalTax, selected.currency)}</span></div>
                  <div className="flex justify-between font-bold text-base border-t border-border pt-1.5"><span>{t('billing.invoicespanel.total_ttc')}</span><span>{fmtAmount(selected.total, selected.currency)}</span></div>
                </div>
                {selected.fromTemplate && selected.appliedTemplateName && <Badge variant="outline">{t('billing.invoicespanel.tarif_issu_du_modele', { appliedTemplateName: selected.appliedTemplateName })}</Badge>}
                {selected.paidAt && <p className="text-green-700">{t('billing.invoicespanel.payee_le', { value: fmtDate(selected.paidAt) })}</p>}
                {selected.cancelledAt && <p className="text-red-700">{t('billing.invoicespanel.annulee_le', { value: fmtDate(selected.cancelledAt) })}{selected.cancellationReason ? ` — ${selected.cancellationReason}` : ''}</p>}

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => void openPdf(selected)} disabled={busy === `pdf-${selected.id}`}>
                    {busy === `pdf-${selected.id}` ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <ExternalLink className="w-4 h-4 mr-1.5" />}{t('billing.invoicespanel.pdf')}
                  </Button>
                  {mode === 'staff' && (
                    <>
                      {['DRAFT', 'ISSUED'].includes(selected.status) && <Button variant="outline" disabled={busy === selected.id} onClick={() => void cancel(selected)}><Ban className="w-4 h-4 mr-1.5" />{t('admin.annuler')}</Button>}
                      {['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(selected.status) && <Button variant="outline" disabled={busy === selected.id} onClick={() => void markPaid(selected)}><CheckCircle2 className="w-4 h-4 mr-1.5" />{t('billing.invoicespanel.marquer_payee')}</Button>}
                      {selected.status === 'PAID' && <Button variant="outline" disabled={busy === selected.id} onClick={() => void creditNote(selected)}>{t('billing.invoicespanel.emettre_un_avoir')}</Button>}
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
