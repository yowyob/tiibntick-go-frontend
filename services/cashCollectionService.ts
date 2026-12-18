import apiClient from '@/lib/axios'

/**
 * Espèces encaissées par le livreur (Core gofp, lot L5) : il reverse la part de la plateforme depuis son wallet Kernel
 * avec un code (défi puis reversement).
 *   GET  /api/v1/gofp/cash-collections/mine                          ce qu'il doit encore
 *   POST /api/v1/gofp/cash-collections/{deliveryId}/remit/challenge  le Kernel envoie un code
 *   POST /api/v1/gofp/cash-collections/{deliveryId}/remit            confirme (challengeToken + code)
 */
const BASE = '/api/v1/gofp/cash-collections'

export interface CashCollection {
  deliveryId: string
  status: string
  expectedAmount?: number
  collectedAmount?: number
  amountToRemit?: number
  currency: string
}

export interface RemitChallenge {
  deliveryId: string
  challengeToken: string
  expiresInSeconds?: number
  codePreview?: string
}

const num = (v: unknown): number | undefined => (v == null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v))

export function toCollection(d: any): CashCollection {
  return {
    deliveryId: String(d?.deliveryId ?? ''),
    status: String(d?.status ?? ''),
    expectedAmount: num(d?.expectedAmount),
    collectedAmount: num(d?.collectedAmount),
    amountToRemit: num(d?.amountToRemit),
    currency: d?.currency ?? 'XAF',
  }
}

export async function listMyCashCollections(): Promise<CashCollection[]> {
  const res = await apiClient.get(`${BASE}/mine`)
  return (Array.isArray(res.data) ? res.data : []).map(toCollection)
}

export async function startRemit(deliveryId: string): Promise<RemitChallenge> {
  const res = await apiClient.post(`${BASE}/${deliveryId}/remit/challenge`)
  const d = res.data ?? {}
  return {
    deliveryId: String(d.deliveryId ?? deliveryId),
    challengeToken: String(d.challengeToken ?? ''),
    expiresInSeconds: num(d.expiresInSeconds),
    codePreview: d.codePreview ?? undefined,
  }
}

export async function confirmRemit(deliveryId: string, challengeToken: string, code: string): Promise<CashCollection> {
  const res = await apiClient.post(`${BASE}/${deliveryId}/remit`, { challengeToken, code })
  return toCollection(res.data)
}

/** Reste à reverser pour une collecte (0 si rien). */
export const owed = (c: CashCollection): number => Math.max(0, c.amountToRemit ?? 0)
