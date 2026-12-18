import apiClient from '@/lib/axios'

/**
 * Rapports de facturation du Core (tnt-billing-report) : /api/v1/billing/reports.
 * Le tenant est celui du jeton. Les rapports du tenant (revenus, commissions, marges, KPI, modèles) sont réservés à
 * la gestion (report:read) ; un livreur n'obtient que ses propres rapports (report:own) en passant son identifiant.
 */
const R = '/api/v1/billing/reports'

export interface Period { from: string; to: string }
export interface Amount { amount: number; currency: string }

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

const amt = (m: any, fallback = 'XAF'): Amount =>
  m && typeof m === 'object'
    ? { amount: num(m.amount), currency: String(m.currency ?? fallback) }
    : { amount: num(m), currency: fallback }

/** YYYY-MM-DD en heure locale (évite le décalage d'un jour de toISOString). */
export function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function currentMonth(now = new Date()): Period {
  return { from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDay(new Date(now.getFullYear(), now.getMonth() + 1, 0)) }
}

const q = (p: Period, currency = 'XAF') => ({ from: p.from, to: p.to, currency })

// ── Revenus ─────────────────────────────────────────────────────────────────

export interface RevenueReport {
  totalInvoicesGenerated: number
  totalInvoicesPaid: number
  totalInvoicesCancelled: number
  totalInvoicesOverdue: number
  grossRevenue: Amount
  collectedRevenue: Amount
  cancelledRevenue: Amount
  overdueRevenue: Amount
  totalTaxCollected: Amount
  netRevenue: Amount
  collectionRatePercent: number
  countries: Array<{ countryCode: string; invoiceCount: number; revenue: Amount; taxAmount: Amount }>
}

export async function getRevenueReport(p: Period, currency = 'XAF'): Promise<RevenueReport> {
  const d = (await apiClient.get(`${R}/revenue`, { params: q(p, currency) })).data ?? {}
  return {
    totalInvoicesGenerated: num(d.totalInvoicesGenerated),
    totalInvoicesPaid: num(d.totalInvoicesPaid),
    totalInvoicesCancelled: num(d.totalInvoicesCancelled),
    totalInvoicesOverdue: num(d.totalInvoicesOverdue),
    grossRevenue: amt(d.grossRevenue, currency),
    collectedRevenue: amt(d.collectedRevenue, currency),
    cancelledRevenue: amt(d.cancelledRevenue, currency),
    overdueRevenue: amt(d.overdueRevenue, currency),
    totalTaxCollected: amt(d.totalTaxCollected, currency),
    netRevenue: amt(d.netRevenue, currency),
    collectionRatePercent: num(d.collectionRatePercent),
    countries: (d.countryBreakdowns ?? []).map((c: any) => ({
      countryCode: String(c.countryCode ?? ''),
      invoiceCount: num(c.invoiceCount),
      revenue: amt(c.revenue, currency),
      taxAmount: amt(c.taxAmount, currency),
    })),
  }
}

// ── Commissions ─────────────────────────────────────────────────────────────

export interface CommissionReport {
  totalDeliveries: number
  totalCommissionsEarned: Amount
  totalCommissionsPaid: Amount
  totalCommissionsPending: Amount
  averageCommissionRate: number
  actors: Array<{ actorId: string; actorName: string; actorType: string; deliveryCount: number; commissionAmount: Amount; commissionRate: number }>
}

export async function getCommissionReport(p: Period, currency = 'XAF'): Promise<CommissionReport> {
  const d = (await apiClient.get(`${R}/commissions`, { params: q(p, currency) })).data ?? {}
  return {
    totalDeliveries: num(d.totalDeliveries),
    totalCommissionsEarned: amt(d.totalCommissionsEarned, currency),
    totalCommissionsPaid: amt(d.totalCommissionsPaid, currency),
    totalCommissionsPending: amt(d.totalCommissionsPending, currency),
    averageCommissionRate: num(d.averageCommissionRate),
    actors: (d.actorBreakdowns ?? []).map((a: any) => ({
      actorId: String(a.actorId ?? ''),
      actorName: String(a.actorName ?? a.actorId ?? ''),
      actorType: String(a.actorType ?? ''),
      deliveryCount: num(a.deliveryCount),
      commissionAmount: amt(a.commissionAmount, currency),
      commissionRate: num(a.commissionRate),
    })),
  }
}

// ── Marges ──────────────────────────────────────────────────────────────────

export interface MarginReport {
  totalRevenue: Amount
  totalCosts: Amount
  grossMargin: Amount
  grossMarginPercent: number
  totalPlatformFees: Amount
  netMargin: Amount
  netMarginPercent: number
  services: Array<{ serviceType: string; deliveryCount: number; revenue: Amount; cost: Amount; margin: Amount; marginPercent: number }>
}

export async function getMarginReport(p: Period, currency = 'XAF'): Promise<MarginReport> {
  const d = (await apiClient.get(`${R}/margins`, { params: q(p, currency) })).data ?? {}
  return {
    totalRevenue: amt(d.totalRevenue, currency),
    totalCosts: amt(d.totalCosts, currency),
    grossMargin: amt(d.grossMargin, currency),
    grossMarginPercent: num(d.grossMarginPercent),
    totalPlatformFees: amt(d.totalPlatformFees, currency),
    netMargin: amt(d.netMargin, currency),
    netMarginPercent: num(d.netMarginPercent),
    services: (d.serviceBreakdowns ?? []).map((s: any) => ({
      serviceType: String(s.serviceType ?? ''),
      deliveryCount: num(s.deliveryCount),
      revenue: amt(s.revenue, currency),
      cost: amt(s.cost, currency),
      margin: amt(s.margin, currency),
      marginPercent: num(s.marginPercent),
    })),
  }
}

// ── KPI ─────────────────────────────────────────────────────────────────────

export interface KpiSnapshot {
  openInvoicesCount: number
  overdueInvoicesCount: number
  paidInvoicesToday: number
  generatedInvoicesToday: number
  outstandingAmount: Amount
  collectedToday: Amount
  generatedToday: Amount
  dayCollectionRate: number
  monthToDateCollectionRate: number
  averageInvoiceValue: Amount
  averageDaysToPay: number
  snapshotAt?: string
}

export async function getKpiSnapshot(currency = 'XAF'): Promise<KpiSnapshot> {
  const d = (await apiClient.get(`${R}/kpi`, { params: { currency } })).data ?? {}
  return {
    openInvoicesCount: num(d.openInvoicesCount),
    overdueInvoicesCount: num(d.overdueInvoicesCount),
    paidInvoicesToday: num(d.paidInvoicesToday),
    generatedInvoicesToday: num(d.generatedInvoicesToday),
    outstandingAmount: amt(d.outstandingAmount, currency),
    collectedToday: amt(d.collectedToday, currency),
    generatedToday: amt(d.generatedToday, currency),
    dayCollectionRate: num(d.dayCollectionRate),
    monthToDateCollectionRate: num(d.monthToDateCollectionRate),
    averageInvoiceValue: amt(d.averageInvoiceValue, currency),
    averageDaysToPay: num(d.averageDaysToPay),
    snapshotAt: d.snapshotAt,
  }
}

// ── Par émetteur (livreur / organisation) ───────────────────────────────────

export interface IssuerReport {
  totalDeliveries: number
  completedDeliveries: number
  cancelledDeliveries: number
  totalRevenue: Amount
  platformCommission: Amount
  netRevenue: Amount
  finalRevenue: Amount
  templatesApplied: number
  totalSurchargesCollected: Amount
}

/**
 * Rapport financier d'un émetteur. Un livreur ne peut demander que son propre identifiant (utilisateur ou
 * acteur) : toute autre valeur est refusée (403).
 */
export async function getIssuerReport(issuerId: string, p: Period, currency = 'XAF'): Promise<IssuerReport> {
  const d = (await apiClient.get(`${R}/freelancer-org/${encodeURIComponent(issuerId)}`, { params: q(p, currency) })).data ?? {}
  return {
    totalDeliveries: num(d.totalDeliveries),
    completedDeliveries: num(d.completedDeliveries),
    cancelledDeliveries: num(d.cancelledDeliveries),
    totalRevenue: amt(d.totalRevenue, currency),
    platformCommission: amt(d.platformCommission, currency),
    netRevenue: amt(d.netRevenue, currency),
    finalRevenue: amt(d.orgFinalRevenue ?? d.netRevenue, currency),
    templatesApplied: num(d.templatesApplied),
    totalSurchargesCollected: amt(d.totalSurchargesCollected, currency),
  }
}

export interface SurchargeAnalytics {
  totalSurchargeRevenue: Amount
  totalSurchargesTriggered: number
  totalDeliveriesWithSurcharge: number
  averageSurchargePerDelivery: number
  breakdown: Array<{ surchargeCode: string; label: string; timesTriggered: number; totalAmount: Amount; triggerRate: number }>
}

export async function getSurchargeAnalytics(
  ownerId: string,
  ownerType: string,
  p: Period,
  currency = 'XAF',
): Promise<SurchargeAnalytics> {
  const d = (await apiClient.get(`${R}/surcharge-analytics`, { params: { ownerOrgId: ownerId, ownerOrgType: ownerType, ...q(p, currency) } })).data ?? {}
  return {
    totalSurchargeRevenue: amt(d.totalSurchargeRevenue, currency),
    totalSurchargesTriggered: num(d.totalSurchargesTriggered),
    totalDeliveriesWithSurcharge: num(d.totalDeliveriesWithSurcharge),
    averageSurchargePerDelivery: num(d.averageSurchargePerDelivery),
    breakdown: (d.surchargeBreakdowns ?? []).map((b: any) => ({
      surchargeCode: String(b.surchargeCode ?? ''),
      label: String(b.labelFr ?? b.surchargeCode ?? ''),
      timesTriggered: num(b.timesTriggered),
      totalAmount: amt(b.totalAmount, currency),
      triggerRate: num(b.triggerRate),
    })),
  }
}

// ── Usage des modèles (gestion) ─────────────────────────────────────────────

export interface TemplateUsage {
  templateCode?: string
  totalPoliciesCreated: number
  totalDeliveriesBilled: number
  totalRevenue: Amount
  averageRevenuePerDelivery: number
  actors: Array<{ actorId: string; actorOrgType: string; deliveriesBilled: number; revenueGenerated: Amount }>
}

export async function getTemplateUsage(p: Period, templateCode?: string, currency = 'XAF'): Promise<TemplateUsage> {
  const d = (await apiClient.get(`${R}/template-usage`, { params: { ...q(p, currency), ...(templateCode ? { templateCode } : {}) } })).data ?? {}
  return {
    templateCode: d.templateCode ?? undefined,
    totalPoliciesCreated: num(d.totalPoliciesCreated),
    totalDeliveriesBilled: num(d.totalDeliveriesBilled),
    totalRevenue: amt(d.totalRevenue, currency),
    averageRevenuePerDelivery: num(d.averageRevenuePerDelivery),
    actors: (d.actorBreakdowns ?? []).map((a: any) => ({
      actorId: String(a.actorId ?? ''),
      actorOrgType: String(a.actorOrgType ?? ''),
      deliveriesBilled: num(a.deliveriesBilled),
      revenueGenerated: amt(a.revenueGenerated, currency),
    })),
  }
}

// ── Export CSV ──────────────────────────────────────────────────────────────

export type CsvReport = 'revenue' | 'commissions' | 'margins'

export interface CsvFile { filename: string; content: string }

/** Le CSV est renvoyé tel quel par le Core ; le nom de fichier vient de son en-tête Content-Disposition. */
export async function exportCsv(kind: CsvReport, p: Period, currency = 'XAF'): Promise<CsvFile> {
  const res = await apiClient.get(`${R}/${kind}/export/csv`, {
    params: q(p, currency),
    responseType: 'text',
    transformResponse: (r) => r,
  })
  const disposition = String(res.headers?.['content-disposition'] ?? '')
  const match = /filename="?([^";]+)"?/i.exec(disposition)
  return { filename: match?.[1] ?? `${kind}-${p.from}-${p.to}.csv`, content: typeof res.data === 'string' ? res.data : '' }
}

/** Télécharge un contenu texte dans le navigateur (aucun effet hors navigateur). */
export function saveTextFile(file: CsvFile, mime = 'text/csv;charset=utf-8'): void {
  if (typeof window === 'undefined') return
  const url = URL.createObjectURL(new Blob([file.content], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = file.filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
