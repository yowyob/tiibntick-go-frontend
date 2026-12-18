'use client'

import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useState } from 'react'
import { Loader2, TrendingUp } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import { IssuerReport, Period, SurchargeAnalytics, currentMonth, getIssuerReport, getSurchargeAnalytics } from '@/services/reportService'
import { PeriodPicker, Stat } from './ReportWidgets'
import { fmtAmount } from './format'
import { PageHeader } from '@/components/ui/layout'

/**
 * Revenus du livreur : calculés par le Core à partir des factures qu'il a émises. Un livreur ne voit que son
 * propre rapport (le Core refuse tout autre identifiant). `issuerId` = identifiant utilisateur.
 */
export function RevenuePanel({ issuerId }: { issuerId?: string }) {
  const tr = useT()
  const t = useT()
  const [period, setPeriod] = useState<Period>(currentMonth())
  const [report, setReport] = useState<IssuerReport | null>(null)
  const [surcharges, setSurcharges] = useState<SurchargeAnalytics | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!issuerId) return
    setLoading(true)
    setError(null)
    try {
      const [r, s] = await Promise.all([
        getIssuerReport(issuerId, period),
        getSurchargeAnalytics(issuerId, 'FREELANCER_ORG', period).catch(() => null),
      ])
      setReport(r); setSurcharges(s)
    } catch (e) {
      setReport(null); setSurcharges(null)
      setError(coreErrorMessage(e, tr('billing.revenuepanel.impossible_de_charger_vos_revenus')))
    } finally { setLoading(false) }
  }, [issuerId, period])

  useEffect(() => { void load() }, [load])

  if (!issuerId) return null

  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader title={t('billing.revenuepanel.mes_revenus')} actions={<PeriodPicker value={period} onChange={setPeriod} />} className="mb-2" />

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {loading && <div className="flex items-center gap-2 text-muted-foreground text-sm"><Loader2 className="w-4 h-4 animate-spin" />{t('billing.revenuepanel.calcul_en_cours')}</div>}

      {report && !loading && (
        <>
          {report.totalDeliveries === 0 && (
            <p className="text-sm text-muted-foreground">{t('billing.revenuepanel.aucune_facture_emise_sur_cette')}</p>
          )}
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <Stat label={t('billing.adminreportspanel.livraisons_facturees')} value={String(report.totalDeliveries)} hint={tr('billing.revenuepanel.payees_annulees', { completedDeliveries: report.completedDeliveries, cancelledDeliveries: report.cancelledDeliveries })} />
            <Stat label={t('billing.revenuepanel.chiffre_d_affaires')} value={fmtAmount(report.totalRevenue.amount, report.totalRevenue.currency)} />
            <Stat label={t('billing.revenuepanel.commission_plateforme')} value={fmtAmount(report.platformCommission.amount, report.platformCommission.currency)} />
            <Stat label={t('billing.revenuepanel.net_pour_vous')} value={fmtAmount(report.finalRevenue.amount, report.finalRevenue.currency)} accent />
          </div>
          {surcharges && surcharges.breakdown.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">{t('billing.revenuepanel.majorations_percues', { value: fmtAmount(surcharges.totalSurchargeRevenue.amount, surcharges.totalSurchargeRevenue.currency) })}</CardTitle></CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                {surcharges.breakdown.map((b) => (
                  <div key={b.surchargeCode} className="flex justify-between gap-3"><span>{b.label} <span className="text-muted-foreground">× {b.timesTriggered}</span></span><span>{fmtAmount(b.totalAmount.amount, b.totalAmount.currency)}</span></div>
                ))}
              </CardContent>
            </Card>
          )}
          {report.templatesApplied > 0 && <p className="text-xs text-muted-foreground">{t('billing.revenuepanel.livraison_s_facturee_s_avec', { templatesApplied: report.templatesApplied })}</p>}
        </>
      )}
    </div>
  )
}
