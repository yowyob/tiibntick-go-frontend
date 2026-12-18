import { translate, lazyValue } from '@/lib/i18n/global'
import apiClient from '@/lib/axios'

/**
 * Portefeuille Kernel de l'utilisateur connecté (Core : /billing/kernel-wallet/*).
 * Identité = JWT ; aucun identifiant n'est passé en paramètre.
 */
const API = '/billing/kernel-wallet'

export interface KernelWallet { id: string; ownerName?: string; balance: number; currency: string }
export interface WalletTransaction { id: string; type: string; amount: number; description?: string; createdAt?: string }
export interface RechargeOrder { orderId: string; status: string; amount: number; currency: string; redirectUrl?: string; createdAt?: string }

const toWallet = (d: any): KernelWallet => ({
  id: String(d?.id ?? ''),
  ownerName: d?.ownerName,
  balance: Number(d?.balance ?? 0),
  currency: 'XAF',
})

const toOrder = (d: any): RechargeOrder => ({
  orderId: String(d?.orderId ?? ''),
  status: String(d?.status ?? ''),
  amount: Number(d?.amount ?? 0),
  currency: d?.currency ?? 'XAF',
  redirectUrl: d?.redirectUrl ?? undefined,
  createdAt: d?.createdAt,
})

/** null = pas encore de portefeuille (404) ou accès refusé (403, voir `walletForbidden`). */
export async function getMyWallet(): Promise<KernelWallet | null> {
  try {
    return toWallet((await apiClient.get(`${API}/me`)).data)
  } catch (e: any) {
    if (e?.response?.status === 404) return null
    throw e
  }
}

export async function createMyWallet(label?: string): Promise<KernelWallet> {
  return toWallet((await apiClient.post(`${API}/me`, label ? { label } : {})).data)
}

export async function getMyTransactions(): Promise<WalletTransaction[]> {
  const res = await apiClient.get(`${API}/me/transactions`)
  return (Array.isArray(res.data) ? res.data : []).map((t: any) => ({
    id: String(t.id ?? t.transactionId ?? ''),
    type: String(t.type ?? t.transactionType ?? 'TRANSACTION'),
    amount: Number(t.amount ?? 0),
    description: t.description ?? t.reference,
    createdAt: t.createdAt ?? t.occurredAt ?? t.date,
  }))
}

export async function listRechargeOrders(limit = 10): Promise<RechargeOrder[]> {
  const res = await apiClient.get(`${API}/me/recharge-orders`, { params: { limit } })
  return (Array.isArray(res.data) ? res.data : []).map(toOrder)
}

export interface RechargeInput { amount: number; provider: string; method: string; payerReference?: string }

/** Les valeurs de `provider` et `method` sont celles du Kernel (passerelle de paiement). */
export async function rechargeWallet(input: RechargeInput): Promise<RechargeOrder> {
  const idempotencyKey = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
  const res = await apiClient.post(`${API}/me/recharge`, {
    amount: input.amount,
    currency: 'XAF',
    provider: input.provider,
    method: input.method,
    payerReference: input.payerReference || undefined,
    idempotencyKey,
  })
  return toOrder(res.data)
}

export async function refreshRechargeOrder(orderId: string): Promise<RechargeOrder> {
  return toOrder((await apiClient.post(`${API}/recharge-orders/${orderId}/refresh`)).data)
}

// ── Moyens de paiement proposés (valeurs exactes de la passerelle Kernel) ─────

/**
 * Le Kernel n'accepte que deux couples opérateur/méthode : MYCOOLPAY + MOBILE_MONEY et STRIPE + CARD.
 * L'utilisateur choisit un moyen de paiement dans une liste ; il ne saisit jamais ces codes techniques.
 */
export interface PaymentOption {
  id: 'MOBILE_MONEY' | 'CARD'
  label: string
  hint: string
  provider: string
  method: string
  /** Mobile Money : le numéro à débiter est obligatoire. Carte : saisie sur la page sécurisée de l'opérateur. */
  needsPhone: boolean
}

export const PAYMENT_OPTIONS: PaymentOption[] = lazyValue(() => {
  return (
([
  {
    id: 'MOBILE_MONEY',
    label: 'Mobile Money',
    hint: translate('services.walletservice.mtn_ou_orange_vous_validez'),
    provider: 'MYCOOLPAY',
    method: 'MOBILE_MONEY',
    needsPhone: true,
  },
  {
    id: 'CARD',
    label: translate('services.walletservice.carte_bancaire'),
    hint: translate('services.walletservice.vous_etes_redirige_vers_la'),
    provider: 'STRIPE',
    method: 'CARD',
    needsPhone: false,
  },
])
  )
})

export const RECHARGE_STATUS_LABEL: Record<string, string> = lazyValue(() => ({
  PENDING_PAYMENT: translate('services.walletservice.en_attente_de_paiement'),
  RECHARGED: translate('services.walletservice.rechargee'),
  FAILED: translate('services.walletservice.echouee'),
  CANCELLED: translate('livraison.id.suivi.annulee'),
  EXPIRED: translate('services.walletservice.expiree'),
}))

export const isTerminalOrder = (status: string) => ['RECHARGED', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(status)

/**
 * Numéro Mobile Money camerounais → 9 chiffres locaux (« 670000000 »), le format attendu par le Core.
 * Accepte « 6 70 00 00 00 », « +237 670000000 », « 237670000000 », « 00237670000000 ». null = numéro invalide.
 */
export function normalizeCmPhone(raw: string): string | null {
  let d = String(raw ?? '').replace(/[\s.\-()]/g, '')
  if (d.startsWith('+')) d = d.slice(1)
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('237') && d.length === 12) d = d.slice(3)
  return /^6\d{8}$/.test(d) ? d : null
}

export interface FieldErrors { [field: string]: string | undefined }

/** Montant en XAF : entier strictement positif (le franc CFA n'a pas de centimes). */
export function validateAmount(raw: string | number, max?: number): string | undefined {
  const n = Number(raw)
  if (raw === '' || raw === null || raw === undefined || !Number.isFinite(n)) return 'Saisissez un montant.'
  if (!Number.isInteger(n) || n <= 0) return translate('services.walletservice.le_montant_doit_etre_un')
  if (max !== undefined && n > max) return `Solde insuffisant (disponible : ${Math.floor(max)} FCFA).`
  return undefined
}

export function validateRecharge(input: { amount: string; option: PaymentOption; phone: string }): {
  errors: FieldErrors
  ok: boolean
  payerReference?: string
} {
  const errors: FieldErrors = { amount: validateAmount(input.amount) }
  let payerReference: string | undefined
  if (input.option.needsPhone) {
    const p = normalizeCmPhone(input.phone)
    if (!p) errors.phone = translate('wallet.withdrawform.numero_mobile_money_invalide_ex')
    else payerReference = p
  }
  return { errors, ok: !errors.amount && !errors.phone, payerReference }
}

// ── Recevoir de l'argent (code de réception) ──────────────────────────────────

export interface ReceiveCode { code: string; expiresAt?: string }

/** Génère un code temporaire que l'expéditeur saisit pour vous envoyer de l'argent. */
export async function generateReceiveCode(): Promise<ReceiveCode> {
  const d = (await apiClient.post(`${API}/me/receive-codes`)).data ?? {}
  return { code: String(d.code ?? ''), expiresAt: d.expiresAt ?? undefined }
}

// ── Opérations confirmées par un code envoyé par le Kernel (défi → code) ──────

export interface Challenge { challengeToken: string; expiresInSeconds?: number; codePreview?: string }

const toChallenge = (d: any): Challenge => ({
  challengeToken: String(d?.challengeToken ?? ''),
  expiresInSeconds: d?.expiresInSeconds != null ? Number(d.expiresInSeconds) : undefined,
  codePreview: d?.codePreview ?? undefined,
})

export interface TransferInput { recipientCode: string; amount: number; reference?: string }

/** Étape 1 du transfert : le Kernel envoie un code de confirmation à l'expéditeur. */
export async function transferChallenge(input: TransferInput): Promise<Challenge> {
  return toChallenge(
    (await apiClient.post(`${API}/me/transfers/challenge`, {
      recipientCode: input.recipientCode.trim().toUpperCase(),
      amount: input.amount,
      reference: input.reference?.trim() || undefined,
    })).data,
  )
}

/** Étape 2 : confirme le transfert avec le jeton du défi et le code reçu. */
export async function confirmTransfer(input: TransferInput & { challengeToken: string; code: string }): Promise<void> {
  await apiClient.post(`${API}/me/transfers`, {
    recipientCode: input.recipientCode.trim().toUpperCase(),
    amount: input.amount,
    reference: input.reference?.trim() || undefined,
    challengeToken: input.challengeToken,
    code: input.code.trim(),
  })
}

/** Le Kernel peut suspendre les retraits (maintenance) : on le sait avant de laisser l'utilisateur saisir. */
export async function withdrawalsAvailable(): Promise<boolean> {
  try {
    return !!(await apiClient.get(`${API}/withdrawals/availability`)).data?.available
  } catch {
    return false
  }
}

export interface WithdrawInput { amount: number; phoneNumber: string; recipientName?: string }

/** Étape 1 du retrait vers Mobile Money. */
export async function withdrawalChallenge(input: WithdrawInput): Promise<Challenge> {
  return toChallenge((await apiClient.post(`${API}/me/withdrawals/challenge`, { amount: input.amount, phoneNumber: input.phoneNumber })).data)
}

/** Étape 2 : confirme le retrait. Seul le Mobile Money est supporté pour le retrait. */
export async function confirmWithdrawal(input: WithdrawInput & { challengeToken: string; code: string }): Promise<void> {
  await apiClient.post(`${API}/me/withdrawals`, {
    amount: input.amount,
    currency: 'XAF',
    phoneNumber: input.phoneNumber,
    method: 'MOBILE_MONEY',
    recipientName: input.recipientName?.trim() || undefined,
    challengeToken: input.challengeToken,
    code: input.code.trim(),
  })
}
