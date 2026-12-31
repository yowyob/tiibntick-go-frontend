import { Badge } from '@/components/ui/badge'
import { translate, lazyValue } from '@/lib/i18n/global'
import { cn } from '@/lib/utils'
import { INVOICE_STATUS_LABEL } from '@/services/invoiceService'
import { appLocale } from '@/lib/formatDate'

/** 12 500 — séparateur de milliers insécable, sans décimales pour le franc CFA. */
export function fmtAmount(n: number | undefined | null, currency = 'XAF'): string {
  const v = Math.round(Number(n ?? 0))
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return `${v < 0 ? '-' : ''}${s} ${currency === 'XAF' ? 'FCFA' : currency}`
}

export function fmtDate(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(appLocale(), { day: '2-digit', month: 'short', year: 'numeric' })
}

const INVOICE_TONE: Record<string, string> = {
  PAID: 'bg-green-100 text-green-700 border-green-200',
  ISSUED: 'bg-blue-100 text-blue-700 border-blue-200',
  PARTIALLY_PAID: 'bg-amber-100 text-amber-700 border-amber-200',
  OVERDUE: 'bg-red-100 text-red-700 border-red-200',
  CANCELLED: 'bg-muted text-muted-foreground border-border',
  DRAFT: 'bg-muted text-muted-foreground border-border',
}

export function InvoiceStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn('text-[11px]', INVOICE_TONE[status] ?? INVOICE_TONE.DRAFT)}>
      {INVOICE_STATUS_LABEL[status] ?? status}
    </Badge>
  )
}

const POLICY_LABEL: Record<string, string> = lazyValue(() => ({
  DRAFT: translate('billing.format.policy_draft'),
  ACTIVE: translate('billing.format.policy_active'),
  INACTIVE: translate('billing.format.policy_inactive'),
  ARCHIVED: translate('billing.format.policy_archived'),
}))
const POLICY_TONE: Record<string, string> = {
  ACTIVE: 'bg-green-100 text-green-700 border-green-200',
  DRAFT: 'bg-amber-100 text-amber-700 border-amber-200',
  INACTIVE: 'bg-muted text-muted-foreground border-border',
  ARCHIVED: 'bg-muted text-muted-foreground border-border',
}

export function PolicyStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn('text-[11px]', POLICY_TONE[status] ?? POLICY_TONE.INACTIVE)}>
      {POLICY_LABEL[status] ?? status}
    </Badge>
  )
}

/** Libellé court d'un type de source de grille renvoyé par le Core. */
export const PRICING_SOURCE_LABEL: Record<string, string> = lazyValue(() => ({
  POLICY: translate('billing.format.source_policy'),
  LEGACY_GRID: translate('billing.format.source_legacy'),
  PLATFORM_DEFAULT: translate('billing.format.source_default'),
}))
