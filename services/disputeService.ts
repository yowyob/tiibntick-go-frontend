import { translate, lazyValue } from '@/lib/i18n/global'
import apiClient from '@/lib/axios'

const API_URL = '/api/v1/disputes'

export const DISPUTE_CAUSE_OPTIONS = lazyValue(() => {
  return (
([
  { value: 'PACKAGE_LOST', label: translate('app.colis_perdu') },
  { value: 'PACKAGE_DAMAGED', label: translate('app.colis_endommage_2') },
  { value: 'DELIVERY_DELAYED', label: translate('services.disputeservice.livraison_retardee') },
  { value: 'WRONG_CONTENT', label: translate('services.disputeservice.contenu_incorrect') },
  { value: 'NON_DELIVERY', label: translate('app.non_livraison') },
  { value: 'FRAUD', label: translate('services.disputeservice.fraude') },
  { value: 'PAYMENT_DISPUTE', label: translate('services.disputeservice.litige_de_paiement') },
  { value: 'OTHER', label: translate('services.disputeservice.autre') },
] as const)
  )
})

export type DisputeCause = (typeof DISPUTE_CAUSE_OPTIONS)[number]['value']
export type DisputeCategory = 'MISSION_GO' | 'FREELANCER_CLAIM'
export type DisputePriority = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL'
export type ClaimantType = 'CLIENT' | 'FREELANCER'
export type RespondentType = 'FREELANCER' | 'PLATFORM' | 'AGENCY'

export interface OpenDisputePayload {
  cause: DisputeCause | string
  category: DisputeCategory | string
  priority?: DisputePriority | string
  claimantId: string
  claimantType: ClaimantType | string
  respondentId: string
  respondentType: RespondentType | string
  missionId?: string
  packageId?: string | null
  trackingCode?: string | null
  description: string
  respondentOrgId?: string | null
  impliedSubDelivererId?: string | null
  subDelivererInvolved?: boolean | null
}

export interface DisputeSummary {
  id: string
  reference: string
  tenantId: string
  status: string
  cause: string
  category: string
  priority: string
  claimantId: string
  claimantType: string
  respondentId: string
  respondentType: string
  missionId?: string
  packageId?: string
  trackingCode?: string
  filedAt?: string
  deadline?: string
  assignedMediatorId?: string
  evidenceCount?: number
}

export interface DisputeEvidence {
  id: string
  disputeId: string
  submittedBy: string
  submitterType: string
  type: string
  fileKey: string
  description?: string
  submittedAt?: string
  verified?: boolean
  verifiedAt?: string
  verifiedByMediatorId?: string
  blockchainRef?: string
  evidenceHash?: string
}

export interface DisputeComment {
  id: string
  authorId: string
  authorType: 'CLAIMANT' | 'RESPONDENT' | 'MEDIATOR' | string
  content: string
  internal: boolean
  postedAt?: string
}

export interface DisputeSla {
  responseHours?: number
  investigationDays?: number
  resolutionDays?: number
  responseDeadline?: string
  resolutionDeadline?: string
  responseBreached?: boolean
  resolutionBreached?: boolean
}

export interface DisputeDetail extends DisputeSummary {
  description?: string
  resolution?: {
    type?: string
    compensationRequired?: boolean
    mediatorId?: string
    summary?: string
    occurredAt?: string
  } | null
  compensation?: {
    amount?: number
    currency?: string
    method?: string
    beneficiaryId?: string
    paymentReference?: string
    approvedAt?: string
    paidAt?: string
    paid?: boolean
    formatted?: string
  } | null
  evidences?: DisputeEvidence[]
  /** Fil de discussion ; les notes internes ne sont renvoyées qu'aux médiateurs. */
  comments?: DisputeComment[]
  sla?: DisputeSla | null
  respondentOrgId?: string | null
  impliedSubDelivererId?: string | null
  subDelivererInvolved?: boolean | null
}

export interface DisputePage {
  content: DisputeSummary[]
  page: number
  size: number
  totalElements: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface DisputeOpened {
  id: string
  reference: string
  status: string
  priority: string
  filedAt?: string
  deadline?: string
}

export interface AddDisputeEvidencePayload {
  submittedBy: string
  submitterType: 'CLAIMANT' | 'RESPONDENT' | string
  evidenceType: 'PHOTO' | 'VIDEO' | 'DOCUMENT' | string
  fileKey: string
  description?: string
  evidenceHash?: string
}

export interface AddDisputeCommentPayload {
  authorId: string
  authorType: 'CLAIMANT' | 'RESPONDENT' | string
  content: string
  isInternal?: boolean
}

export async function openDispute(payload: OpenDisputePayload): Promise<DisputeOpened> {
  const response = await apiClient.post<DisputeOpened>(API_URL, {
    priority: 'NORMAL',
    ...payload,
  })
  return response.data
}

export async function listMyDisputes(params?: {
  status?: string
  page?: number
  size?: number
  missionId?: string
}): Promise<DisputePage> {
  const response = await apiClient.get<DisputePage>(API_URL, {
    params: {
      status: params?.status,
      missionId: params?.missionId,
      page: params?.page ?? 0,
      size: params?.size ?? 50,
    },
  })
  return (
    response.data ?? {
      content: [],
      page: 0,
      size: 50,
      totalElements: 0,
      hasNext: false,
      hasPrevious: false,
    }
  )
}

export async function listDisputesByClaimant(claimantId: string): Promise<DisputeSummary[]> {
  const response = await apiClient.get<DisputeSummary[]>(`${API_URL}/by-claimant/${claimantId}`)
  return Array.isArray(response.data) ? response.data : []
}

export async function getDisputeById(id: string): Promise<DisputeDetail> {
  const response = await apiClient.get<DisputeDetail>(`${API_URL}/${id}`)
  return response.data
}

export async function addDisputeComment(
  disputeId: string,
  payload: AddDisputeCommentPayload,
): Promise<DisputeDetail> {
  const response = await apiClient.post<DisputeDetail>(`${API_URL}/${disputeId}/comments`, {
    isInternal: false,
    ...payload,
  })
  return response.data
}

export async function withdrawDispute(disputeId: string, claimantId: string): Promise<DisputeDetail> {
  const response = await apiClient.delete<DisputeDetail>(`${API_URL}/${disputeId}`, {
    data: { claimantId },
  })
  return response.data
}

export async function addDisputeEvidence(
  disputeId: string,
  payload: AddDisputeEvidencePayload,
): Promise<DisputeDetail> {
  const response = await apiClient.post<DisputeDetail>(`${API_URL}/${disputeId}/evidences`, payload)
  return response.data
}

export async function listDisputeEvidences(disputeId: string): Promise<DisputeEvidence[]> {
  const response = await apiClient.get<DisputeEvidence[]>(`${API_URL}/${disputeId}/evidences`)
  return Array.isArray(response.data) ? response.data : []
}

export function disputeCauseLabel(cause: string): string {
  return DISPUTE_CAUSE_OPTIONS.find((o) => o.value === cause)?.label ?? cause
}
