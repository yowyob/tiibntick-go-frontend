import { translate, lazyValue } from '@/lib/i18n/global'
import apiClient from '@/lib/axios'

/**
 * Factures du Core (tnt-billing-invoice) : /api/v1/billing/invoices.
 *  - /mine         : factures dont l'utilisateur est le client
 *  - /issued/mine  : factures émises par l'utilisateur (un livreur)
 *  - le détail, le PDF, l'annulation et l'avoir suivent les droits que le Core applique ligne par ligne ;
 *    marquer « payée » est réservé à la gestion.
 */
const I = '/api/v1/billing/invoices'

export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED' | string

export interface InvoiceLine {
  description: string
  quantity: number
  unitPrice: number
  taxRate: number
  total: number
  type?: string
}

export interface Invoice {
  id: string
  number: string
  status: InvoiceStatus
  missionId?: string
  clientId?: string
  currency: string
  subtotal: number
  totalTax: number
  total: number
  net: number
  lines: InvoiceLine[]
  discounts: Array<{ label: string; amount: number }>
  surcharges: Array<{ label: string; amount: number }>
  issuerOrgType?: string
  issuerOrgId?: string
  issuerTradeName?: string
  vatApplicable?: boolean
  fromTemplate: boolean
  appliedTemplateName?: string
  issuedAt?: string
  dueAt?: string
  paidAt?: string
  cancelledAt?: string
  cancellationReason?: string
  createdAt?: string
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/** Un montant du Core est {amount, currency} ; on tolère aussi un nombre brut. */
const amount = (m: any): number => (m && typeof m === 'object' ? num(m.amount) : num(m))
const currencyOf = (m: any): string | undefined => (m && typeof m === 'object' ? m.currency : undefined)

export function toInvoice(d: any): Invoice {
  const lines: InvoiceLine[] = (Array.isArray(d?.lines) ? d.lines : []).map((l: any) => ({
    description: String(l?.description ?? ''),
    quantity: num(l?.quantity ?? 1),
    unitPrice: amount(l?.unitPrice),
    taxRate: num(l?.taxRatePercent),
    total: amount(l?.lineTotal),
    type: l?.type ?? undefined,
  }))
  return {
    id: String(d?.id ?? ''),
    number: String(d?.number?.value ?? d?.number ?? ''),
    status: String(d?.status ?? 'DRAFT'),
    missionId: d?.missionId ?? undefined,
    clientId: d?.clientId ?? undefined,
    currency: currencyOf(d?.totalIncTax) ?? currencyOf(d?.netAmount) ?? 'XAF',
    subtotal: amount(d?.subtotalExTax),
    totalTax: amount(d?.totalTax),
    total: amount(d?.totalIncTax),
    net: amount(d?.netAmount) || amount(d?.totalIncTax),
    lines,
    discounts: (Array.isArray(d?.discounts) ? d.discounts : []).map((x: any) => ({
      label: String(x?.description ?? ''),
      amount: amount(x?.appliedAmount),
    })),
    surcharges: (Array.isArray(d?.surchargeLines) ? d.surchargeLines : []).map((x: any) => ({
      label: String(x?.labelFr ?? x?.surchargeCode ?? ''),
      amount: amount(x?.amount),
    })),
    issuerOrgType: d?.issuerOrgType ?? undefined,
    issuerOrgId: d?.issuerOrgId ?? undefined,
    issuerTradeName: d?.issuerTradeName ?? undefined,
    vatApplicable: d?.vatApplicable ?? undefined,
    fromTemplate: !!d?.isFromTemplate,
    appliedTemplateName: d?.appliedTemplateName ?? undefined,
    issuedAt: d?.issuedAt ?? undefined,
    dueAt: d?.dueAt ?? undefined,
    paidAt: d?.paidAt ?? undefined,
    cancelledAt: d?.cancelledAt ?? undefined,
    cancellationReason: d?.cancellationReason ?? undefined,
    createdAt: d?.createdAt ?? undefined,
  }
}

const list = (data: unknown): Invoice[] => (Array.isArray(data) ? data : []).map(toInvoice)

/** Factures reçues en tant que client, plus récentes d'abord. */
export async function listMyInvoices(): Promise<Invoice[]> {
  return list((await apiClient.get(`${I}/mine`)).data)
}

/** Factures émises par l'utilisateur (livreur), plus récentes d'abord. */
export async function listIssuedInvoices(): Promise<Invoice[]> {
  return list((await apiClient.get(`${I}/issued/mine`)).data)
}

export async function getInvoice(id: string): Promise<Invoice> {
  return toInvoice((await apiClient.get(`${I}/${id}`)).data)
}

export async function getInvoiceByNumber(number: string): Promise<Invoice> {
  return toInvoice((await apiClient.get(`${I}/number/${encodeURIComponent(number)}`)).data)
}

export async function listInvoicesByMission(missionId: string): Promise<Invoice[]> {
  return list((await apiClient.get(`${I}/mission/${encodeURIComponent(missionId)}`)).data)
}

/** URL pré-signée du PDF ; le Core renvoie la chaîne brute. */
export async function getInvoicePdfUrl(id: string): Promise<string> {
  const res = await apiClient.get(`${I}/${id}/pdf`, { responseType: 'text', transformResponse: (r) => r })
  const raw = typeof res.data === 'string' ? res.data.trim() : ''
  // Tolère une réponse JSON portant une chaîne.
  return raw.startsWith('"') ? (JSON.parse(raw) as string) : raw
}

export async function cancelInvoice(id: string, reason: string): Promise<Invoice> {
  return toInvoice((await apiClient.post(`${I}/${id}/cancel`, null, { params: { reason } })).data)
}

/** Réservé à la gestion (le Core répond 403 sinon) : les paiements sont confirmés par le flux portefeuille. */
export async function markInvoicePaid(id: string, paymentRef: string): Promise<Invoice> {
  return toInvoice((await apiClient.post(`${I}/${id}/mark-paid`, null, { params: { paymentRef } })).data)
}

export async function issueCreditNote(id: string, reason: string): Promise<void> {
  await apiClient.post(`${I}/${id}/credit-note`, null, { params: { reason } })
}

export const INVOICE_STATUS_LABEL: Record<string, string> = lazyValue(() => ({
  DRAFT: 'Brouillon',
  ISSUED: translate('services.invoiceservice.emise'),
  PARTIALLY_PAID: translate('services.invoiceservice.partiellement_payee'),
  PAID: translate('services.deliverypaymentservice.payee'),
  OVERDUE: 'En retard',
  CANCELLED: translate('livraison.id.suivi.annulee'),
}))
