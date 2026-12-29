import apiClient from '@/lib/axios'

/**
 * Caisse du livreur et ses dettes (Core billing-wallet, D-361).
 *   GET  /api/v1/billing/cash-closures/mine/expected   ce qu'il doit remettre (espèces encaissées pas encore clôturées)
 *   POST /api/v1/billing/cash-closures                 clôture avec le montant réellement remis
 *   GET  /api/v1/billing/debts/mine                    ses dettes (écart de caisse, frais d'annulation…)
 *   POST /api/v1/billing/debts/{id}/repay/challenge    le Kernel envoie un code
 *   POST /api/v1/billing/debts/{id}/repay              rembourse (challengeToken + code)
 * Écart = attendu − remis. Sous le seuil de l'administrateur il est seulement noté ; au-dessus, une dette est ouverte.
 * Erreurs : 409 NOTHING_TO_CLOSE | MIXED_CURRENCIES, 400 montant négatif (texte : `coreErrorMessage`).
 */
const CLOSURES = '/api/v1/billing/cash-closures'
const DEBTS = '/api/v1/billing/debts'

export interface ExpectedCash {
  expected: number
  currency: string
  lines: number
}

export interface CashClosure {
  id: string
  expected: number
  remitted: number
  variance: number
  currency: string
  /** NOTED (écart sous le seuil) ou CASE_OPENED (une dette et un cas ouverts). */
  status: string
  debtId?: string
}

export interface Debt {
  id: string
  reason: string
  amount: number
  currency: string
  status: string
  deliveryId?: string
  createdAt?: string
}

export interface RepayChallenge {
  debtId: string
  challengeToken: string
  codePreview?: string
}

const num = (v: unknown): number => (v == null || v === '' || Number.isNaN(Number(v)) ? 0 : Number(v))

export const toExpected = (d: any): ExpectedCash => ({ expected: num(d?.expected), currency: d?.currency ?? 'XAF', lines: num(d?.lines) })

export const toClosure = (d: any): CashClosure => ({
  id: String(d?.id ?? ''),
  expected: num(d?.expected),
  remitted: num(d?.remitted),
  variance: num(d?.variance),
  currency: d?.currency ?? 'XAF',
  status: String(d?.status ?? ''),
  debtId: d?.debtId ?? undefined,
})

export const toDebt = (d: any): Debt => ({
  id: String(d?.id ?? ''),
  reason: String(d?.reason ?? ''),
  amount: num(d?.amount),
  currency: d?.currency ?? 'XAF',
  status: String(d?.status ?? ''),
  deliveryId: d?.deliveryId ?? undefined,
  createdAt: d?.createdAt ?? undefined,
})

/** À régler : statut OPEN. PENDING (retour aux frais du livreur pas encore livré), REPAID et CANCELLED ne se remboursent pas. */
export const isOpenDebt = (d: Pick<Debt, 'status'>): boolean => d.status.toUpperCase() === 'OPEN'

export const DEBT_REASONS = ['DISPUTE_COMPENSATION', 'RETURN_COST', 'COURIER_REPLACEMENT', 'CASH_VARIANCE', 'CANCELLATION_FEE'] as const
/** Clé de traduction du motif ; un motif inconnu d'un Core plus récent retombe sur un libellé neutre. */
export const debtReasonKey = (reason: string): string => `freelancer.cashclosure.reason_${(DEBT_REASONS as readonly string[]).includes(reason) ? reason : 'OTHER'}`

export async function getExpectedCash(): Promise<ExpectedCash> {
  return toExpected((await apiClient.get(`${CLOSURES}/mine/expected`)).data)
}

/** Les montants en XAF n'ont pas de décimales : le montant remis est arrondi à l'unité avant l'envoi. */
export async function closeMyCash(remittedAmount: number, note?: string): Promise<CashClosure> {
  if (!Number.isFinite(remittedAmount) || remittedAmount < 0) throw new Error('Montant remis invalide.')
  const body: { remittedAmount: number; note?: string } = { remittedAmount: Math.round(remittedAmount) }
  if (note && note.trim()) body.note = note.trim().slice(0, 500)
  return toClosure((await apiClient.post(CLOSURES, body)).data)
}

export async function listMyDebts(): Promise<Debt[]> {
  const res = await apiClient.get(`${DEBTS}/mine`)
  return (Array.isArray(res.data) ? res.data : []).map(toDebt)
}

export async function startRepay(debtId: string): Promise<RepayChallenge> {
  const d = (await apiClient.post(`${DEBTS}/${debtId}/repay/challenge`)).data ?? {}
  return { debtId: String(d.debtId ?? debtId), challengeToken: String(d.challengeToken ?? ''), codePreview: d.codePreview ?? undefined }
}

export async function confirmRepay(debtId: string, challengeToken: string, code: string): Promise<Debt> {
  return toDebt((await apiClient.post(`${DEBTS}/${debtId}/repay`, { challengeToken, code })).data)
}
