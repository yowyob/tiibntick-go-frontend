import apiClient from '@/lib/axios'
import { normalizeAnnouncement, type AnnouncementResponseDTO } from '@/services/announcementService'

/**
 * Choix payé d'un livreur (Core gofp, lot L5, spec §4.1) : le prix est sécurisé avant l'élection.
 *   POST /api/announcements/{id}/responses/{responseId}/selection/challenge   crée l'intention de paiement
 *   POST /api/announcements/{id}/responses/{responseId}/selection/confirm     confirme, puis élit le livreur
 *
 * ESCROW : le Kernel envoie au client un code, saisi à la confirmation (séquestre libéré à la remise).
 * CASH   : pas de code, la confirmation ouvre l'encaissement en espèces du livreur.
 * FUND   : retour payé par le fonds d'indemnisation, rien n'est pris au client.
 * Livraison vers un point relais : un 2e code confirme la garantie de retour (second séquestre, D-152).
 */
export type SelectionMode = 'ESCROW' | 'CASH' | 'FUND'

export interface SelectionGuarantee {
  amount: number
  challengeToken: string
  expiresInSeconds?: number
  codePreview?: string
}

export interface SelectionChallenge {
  intentId: string
  deliveryId: string
  mode: SelectionMode
  amount: number
  currency: string
  platformShare?: number
  courierShare?: number
  challengeToken?: string
  expiresInSeconds?: number
  codePreview?: string
  expiresAt?: string
  /** Présente seulement pour un envoi vers un point relais payé par séquestre. */
  guarantee?: SelectionGuarantee
}

export interface SelectionConfirmInput {
  intentId: string
  challengeToken?: string
  code?: string
  guaranteeChallengeToken?: string
  guaranteeCode?: string
}

export interface SelectionResult {
  deliveryId: string
  mode: SelectionMode
  paymentStatus: string
  guaranteeStatus?: string
  announcement: AnnouncementResponseDTO
}

const base = (announcementId: string, responseId: string) =>
  `/api/announcements/${announcementId}/responses/${responseId}/selection`

const mode = (v: unknown): SelectionMode => {
  const m = String(v ?? '').toUpperCase()
  return m === 'CASH' || m === 'FUND' ? m : 'ESCROW'
}
const num = (v: unknown): number | undefined => (v == null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v))

export function toChallenge(d: any): SelectionChallenge {
  const guaranteeToken = d?.guaranteeChallengeToken
  return {
    intentId: String(d?.intentId ?? ''),
    deliveryId: String(d?.deliveryId ?? ''),
    mode: mode(d?.paymentMode),
    amount: Number(d?.amount ?? 0),
    currency: d?.currency ?? 'XAF',
    platformShare: num(d?.platformShare),
    courierShare: num(d?.courierShare),
    challengeToken: d?.challengeToken ?? undefined,
    expiresInSeconds: num(d?.expiresInSeconds),
    codePreview: d?.codePreview ?? undefined,
    expiresAt: d?.expiresAt ?? undefined,
    guarantee: guaranteeToken
      ? {
          amount: Number(d?.guaranteeAmount ?? d?.amount ?? 0),
          challengeToken: String(guaranteeToken),
          expiresInSeconds: num(d?.guaranteeExpiresInSeconds),
          codePreview: d?.guaranteeCodePreview ?? undefined,
        }
      : undefined,
  }
}

/** Ce que l'écran doit demander au client avant de confirmer. */
export function codesRequired(c: SelectionChallenge): { price: boolean; guarantee: boolean } {
  return { price: c.mode === 'ESCROW', guarantee: c.mode === 'ESCROW' && !!c.guarantee }
}

/** Début du choix : `paymentMode` absent = mode de l'annonce (espèces, sinon séquestre). */
export async function startSelection(announcementId: string, responseId: string, paymentMode?: SelectionMode): Promise<SelectionChallenge> {
  const res = await apiClient.post(`${base(announcementId, responseId)}/challenge`, paymentMode ? { paymentMode } : {})
  return toChallenge(res.data)
}

export async function confirmSelection(announcementId: string, responseId: string, input: SelectionConfirmInput): Promise<SelectionResult> {
  const res = await apiClient.post(`${base(announcementId, responseId)}/confirm`, {
    intentId: input.intentId,
    challengeToken: input.challengeToken || undefined,
    code: input.code || undefined,
    guaranteeChallengeToken: input.guaranteeChallengeToken || undefined,
    guaranteeCode: input.guaranteeCode || undefined,
  })
  const d = res.data ?? {}
  return {
    deliveryId: String(d.deliveryId ?? ''),
    mode: mode(d.paymentMode),
    paymentStatus: String(d.paymentStatus ?? ''),
    guaranteeStatus: d.guaranteeStatus ?? undefined,
    announcement: normalizeAnnouncement(d.announcement),
  }
}

/**
 * Code d'erreur stable du Core (`ProblemDetail`) quand il y en a un, pour distinguer un code faux (à ressaisir)
 * d'un refus définitif (solde, intention expirée).
 */
export function selectionErrorCode(e: any): string | undefined {
  const d = e?.response?.data
  return d?.code ?? d?.error?.code ?? d?.properties?.code ?? undefined
}
