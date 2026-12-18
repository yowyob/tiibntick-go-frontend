import { translate, lazyValue } from '@/lib/i18n/global'
import apiClient from '@/lib/axios'

/**
 * Paiement d'une livraison (gofp) : le client met le prix en séquestre Kernel (libéré au livreur à la remise).
 * Le plus souvent le séquestre est déjà posé au choix du livreur (`selectionPaymentService`) ; ces routes servent à
 * payer une livraison déjà attribuée et à lire l'état du règlement. Le code de réception du livreur n'existe plus.
 *   POST /api/v1/deliveries/{id}/payment/challenge      client  : demande un défi (le Kernel envoie le code)
 *   POST /api/v1/deliveries/{id}/payment                client  : confirme (challengeToken + code)
 *   GET  /api/v1/deliveries/{id}/payment                client ou livreur : état du règlement
 */
export type PaymentState = 'PAID' | 'CASH_COLLECTED' | 'UNPAID' | 'NOT_SETTLED'

export interface PaymentStatus {
  deliveryId: string
  status: PaymentState
  amount?: number
  currency?: string
  method?: string
  payable: boolean
  paidAt?: string
  /** État du séquestre Kernel (ex. HELD) quand il y en a un. */
  escrowStatus?: string
}

export interface PaymentChallenge {
  deliveryId: string
  amount: number
  currency: string
  challengeToken: string
  expiresInSeconds: number
  codePreview?: string
}

export const PAYMENT_LABEL: Record<PaymentState, string> = lazyValue(() => ({
  PAID: translate('services.deliverypaymentservice.payee'),
  CASH_COLLECTED: translate('services.deliverypaymentservice.reglee_en_especes'),
  UNPAID: translate('services.deliverypaymentservice.impayee'),
  NOT_SETTLED: translate('services.deliverypaymentservice.paiement_en_attente'),
}))

const base = (deliveryId: string) => `/api/v1/deliveries/${deliveryId}/payment`

function toStatus(d: any): PaymentStatus {
  return {
    deliveryId: String(d?.deliveryId ?? ''),
    status: (d?.status ?? 'NOT_SETTLED') as PaymentState,
    amount: d?.amount != null ? Number(d.amount) : undefined,
    currency: d?.currency,
    method: d?.method,
    payable: !!d?.payable,
    paidAt: d?.paidAt,
    escrowStatus: d?.escrowStatus ?? undefined,
  }
}

/** Retourne null si l'appelant n'a pas le droit de lire l'état (403) ou si la livraison n'existe pas (404). */
export async function getPaymentStatus(deliveryId: string): Promise<PaymentStatus | null> {
  try {
    const res = await apiClient.get(base(deliveryId))
    return toStatus(res.data)
  } catch (e: any) {
    const s = e?.response?.status
    if (s === 403 || s === 404) return null
    throw e
  }
}

export async function startPayment(deliveryId: string): Promise<PaymentChallenge> {
  const res = await apiClient.post(`${base(deliveryId)}/challenge`)
  const d = res.data ?? {}
  return {
    deliveryId: String(d.deliveryId ?? deliveryId),
    amount: Number(d.amount ?? 0),
    currency: d.currency ?? 'XAF',
    challengeToken: String(d.challengeToken ?? ''),
    expiresInSeconds: Number(d.expiresInSeconds ?? 0),
    codePreview: d.codePreview,
  }
}

export async function confirmPayment(deliveryId: string, challengeToken: string, code: string): Promise<PaymentStatus> {
  const res = await apiClient.post(base(deliveryId), { challengeToken, code })
  return toStatus(res.data)
}

// ── Ce que l'écran doit montrer, calculé à partir de l'état du Core ───────────

export type PaymentViewKind =
  | 'PAID'            // réglée par portefeuille
  | 'CASH_COLLECTED'  // réglée en espèces
  | 'CASH'            // à régler en espèces au livreur : pas de paiement en ligne
  | 'PAYABLE'         // le client peut payer maintenant
  | 'HELD'            // prix déjà en séquestre : rien à payer, libéré au livreur à la remise
  | 'UNREADABLE'      // état illisible (droit manquant) : on laisse tenter, le Core dira pourquoi
  | 'NOT_PAYABLE'     // rien à payer (annulée, pas de tarif)

export interface PaymentView {
  kind: PaymentViewKind
  label: string
  hint?: string
  /** Afficher le bouton « Payer ». */
  canPay: boolean
}

/** L'annonce stocke le mode choisi à l'expédition : « cash » = espèces au livreur (le Core refuse alors le portefeuille). */
export function isCashMethod(method?: string | null): boolean {
  return String(method ?? '').trim().toLowerCase() === 'cash'
}

/**
 * Vue du paiement d'une livraison pour le CLIENT. Le Core autorise le paiement dès que le livreur a généré son
 * code de réception (donc avant la fin de la course), tant que la livraison n'est pas annulée, a un tarif, n'est
 * pas en espèces et n'est pas déjà payée.
 */
export function paymentView(input: {
  deliveryStatus?: string
  tarif?: number | null
  announcementPaymentMethod?: string | null
  payment?: PaymentStatus | null
}): PaymentView {
  const { deliveryStatus, tarif, announcementPaymentMethod, payment } = input
  if (payment?.status === 'PAID') return { kind: 'PAID', label: translate('services.deliverypaymentservice.payee'), canPay: false }
  if (payment?.status === 'CASH_COLLECTED') return { kind: 'CASH_COLLECTED', label: translate('services.deliverypaymentservice.reglee_en_especes'), canPay: false }
  if (payment?.escrowStatus === 'HELD') return { kind: 'HELD', label: translate('services.deliverypaymentservice.status_held'), hint: translate('services.deliverypaymentservice.status_held_hint'), canPay: false }
  if (deliveryStatus === 'CANCELLED') return { kind: 'NOT_PAYABLE', label: translate('services.deliverypaymentservice.livraison_annulee'), canPay: false }
  if (!tarif || tarif <= 0) return { kind: 'NOT_PAYABLE', label: translate('services.deliverypaymentservice.aucun_montant_a_payer'), canPay: false }
  if (isCashMethod(announcementPaymentMethod) || String(payment?.method ?? '').toUpperCase() === 'CASH') {
    return { kind: 'CASH', label: translate('services.deliverypaymentservice.a_regler_en_especes'), hint: translate('services.deliverypaymentservice.vous_remettez_le_montant_directement'), canPay: false }
  }
  if (!payment) {
    return { kind: 'UNREADABLE', label: translate('services.deliverypaymentservice.paiement_par_portefeuille'), hint: translate('services.deliverypaymentservice.l_etat_du_paiement_n'), canPay: true }
  }
  if (payment.payable) return { kind: 'PAYABLE', label: translate('services.deliverypaymentservice.a_payer'), hint: translate('services.deliverypaymentservice.payez_depuis_votre_portefeuille_avec'), canPay: true }
  return {
    kind: 'HELD',
    label: translate('services.deliverypaymentservice.status_held'),
    hint: translate('services.deliverypaymentservice.status_held_hint'),
    canPay: false,
  }
}

/** Ce que voit le LIVREUR : où en est l'encaissement de sa course (il n'a plus de code à générer). */
export function driverPaymentView(input: {
  deliveryStatus?: string
  tarif?: number | null
  announcementPaymentMethod?: string | null
  payment?: PaymentStatus | null
}): { label: string; hint?: string } {
  const { deliveryStatus, tarif, announcementPaymentMethod, payment } = input
  if (payment?.status === 'PAID') return { label: translate('services.deliverypaymentservice.payee_par_le_client') }
  if (payment?.status === 'CASH_COLLECTED') return { label: translate('services.deliverypaymentservice.reglee_en_especes') }
  if (deliveryStatus === 'CANCELLED' || !tarif || tarif <= 0) return { label: translate('services.deliverypaymentservice.rien_a_encaisser') }
  if (isCashMethod(announcementPaymentMethod)) {
    return { label: translate('abonnements.especes'), hint: translate('services.deliverypaymentservice.le_client_vous_remet_le') }
  }
  if (payment?.escrowStatus === 'HELD') {
    return { label: translate('services.deliverypaymentservice.status_held_driver'), hint: translate('services.deliverypaymentservice.status_held_driver_hint') }
  }
  return { label: translate('services.deliverypaymentservice.paiement_non_ouvert'), hint: translate('services.deliverypaymentservice.status_waiting_client_hint') }
}
