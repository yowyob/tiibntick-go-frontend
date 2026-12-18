import apiClient from '@/lib/axios'
import type { DisputeDetail, DisputePage } from '@/services/disputeService'

const API_URL = '/api/v1/disputes'

/** File du tenant (réservée aux médiateurs : le Core ne renvoie que les litiges de l'appelant aux autres). */
export async function listTenantDisputes(params?: {
  status?: string
  priority?: string
  page?: number
  size?: number
}): Promise<DisputePage> {
  const response = await apiClient.get<DisputePage>(API_URL, {
    params: { status: params?.status, priority: params?.priority, page: params?.page ?? 0, size: params?.size ?? 100 },
  })
  return (
    response.data ?? { content: [], page: 0, size: 100, totalElements: 0, hasNext: false, hasPrevious: false }
  )
}

export async function assignMediator(disputeId: string, mediatorId: string): Promise<DisputeDetail> {
  return (await apiClient.put<DisputeDetail>(`${API_URL}/${disputeId}/mediator`, { mediatorId })).data
}

export async function startMediation(disputeId: string): Promise<DisputeDetail> {
  return (await apiClient.post<DisputeDetail>(`${API_URL}/${disputeId}/mediation/start`)).data
}

export interface RulePayload {
  resolutionType: string
  summary: string
  mediatorId: string
  compensationRequired: boolean
  compensationAmount?: number
  compensationCurrency?: string
  compensationMethod?: string
  beneficiaryId?: string
}

export async function ruleDispute(disputeId: string, payload: RulePayload): Promise<DisputeDetail> {
  return (await apiClient.post<DisputeDetail>(`${API_URL}/${disputeId}/mediation/rule`, payload)).data
}

export async function escalateDispute(
  disputeId: string,
  payload: { escalatedBy: string; reason: string; assignedTo?: string },
): Promise<DisputeDetail> {
  return (await apiClient.post<DisputeDetail>(`${API_URL}/${disputeId}/mediation/escalate`, payload)).data
}

export async function closeDispute(
  disputeId: string,
  payload: { closureType: string; summary: string; closedBy: string },
): Promise<DisputeDetail> {
  return (await apiClient.post<DisputeDetail>(`${API_URL}/${disputeId}/close`, payload)).data
}

export async function confirmCompensation(disputeId: string, paymentReference: string): Promise<DisputeDetail> {
  return (await apiClient.post<DisputeDetail>(`${API_URL}/${disputeId}/compensation`, { paymentReference })).data
}

export async function verifyEvidence(disputeId: string, evidenceId: string, mediatorId: string): Promise<unknown> {
  return (await apiClient.put(`${API_URL}/${disputeId}/evidences/${evidenceId}/verify`, { mediatorId })).data
}

export async function requestEvidence(
  disputeId: string,
  payload: { requestedFrom: string; deadline: string; reason: string },
): Promise<unknown> {
  return (await apiClient.post(`${API_URL}/${disputeId}/evidences/request`, payload)).data
}

export async function postMediatorComment(
  disputeId: string,
  payload: { authorId: string; content: string; internal: boolean },
): Promise<DisputeDetail> {
  return (
    await apiClient.post<DisputeDetail>(`${API_URL}/${disputeId}/comments`, {
      authorId: payload.authorId,
      authorType: 'MEDIATOR',
      content: payload.content,
      isInternal: payload.internal,
    })
  ).data
}
