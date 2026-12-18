'use client'

import { translate, lazyValue } from '@/lib/i18n/global'
import { useT } from '@/context/I18nContext'
import { Card, CardContent } from '@/components/ui/card'
import { Period, currentMonth, isoDay } from '@/services/reportService'
import { cn } from '@/lib/utils'

export function Stat({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <Card className={cn(accent && 'border-accent/40 bg-primary/5')}>
      <CardContent className="py-4">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">{label}</p>
        <p className="text-xl font-bold text-foreground mt-1">{value}</p>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </CardContent>
    </Card>
  )
}

const PRESETS: Array<{ label: string; get: () => Period }> = lazyValue(() => {
  return (
([
  { label: translate('billing.reportwidgets.ce_mois'), get: () => currentMonth() },
  { label: translate('billing.reportwidgets.mois_dernier'), get: () => { const n = new Date(); return currentMonth(new Date(n.getFullYear(), n.getMonth() - 1, 1)) } },
  { label: '30 jours', get: () => { const n = new Date(); return { from: isoDay(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 29)), to: isoDay(n) } } },
  { label: translate('billing.reportwidgets.cette_annee'), get: () => { const y = new Date().getFullYear(); return { from: `${y}-01-01`, to: `${y}-12-31` } } },
])
  )
})

/** Période d'un rapport : raccourcis + dates libres (le Core refuse une période inversée). */
export function PeriodPicker({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const t = useT()
  return (
    <div className="flex flex-wrap items-center gap-2">
      {PRESETS.map((p) => (
        <button key={p.label} type="button" onClick={() => onChange(p.get())} className="px-2.5 py-1 text-xs rounded-full border border-border hover:border-accent/40 hover:text-accent-strong transition-colors">{p.label}</button>
      ))}
      <input type="date" aria-label={t('billing.reportwidgets.du')} value={value.from} max={value.to} onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })} className="p-1.5 text-xs rounded border border-border bg-card" />
      <span className="text-xs text-muted-foreground">{t('billing.reportwidgets.au')}</span>
      <input type="date" aria-label={t('billing.reportwidgets.au_2')} value={value.to} min={value.from} onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })} className="p-1.5 text-xs rounded border border-border bg-card" />
    </div>
  )
}
