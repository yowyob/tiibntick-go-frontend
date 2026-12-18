import { translate } from '@/lib/i18n/global'
import apiClient from '@/lib/axios'
import { extractList } from '@/lib/responseList'

/**
 * Modèles tarifaires du Core (tnt-billing-templates) et politiques de facturation qui en découlent
 * (tnt-billing-pricing).
 *
 *  - /api/v1/billing/templates   : catalogue, aperçu de prix, application, modèles personnels, admin catalogue
 *  - /api/v1/billing/policies    : politiques de l'utilisateur (brouillon → active), états, suppression
 *
 * Le tenant est toujours celui du jeton ; `ownerActorId` doit être l'identifiant utilisateur de l'appelant.
 */
const T = '/api/v1/billing/templates'
const P = '/api/v1/billing/policies'

/** Types de propriétaire connus du Core ; un livreur indépendant est une FREELANCER_ORG. */
export type PolicyOwnerType = 'AGENCY' | 'FREELANCER_ORG' | 'POINT' | 'LINK' | 'ADMIN'
export const OWNER_TYPE_FREELANCER: PolicyOwnerType = 'FREELANCER_ORG'

export interface TemplateParameter {
  key: string
  labelFr: string
  labelEn?: string
  defaultValue: string
  minValue?: string
  maxValue?: string
  unit?: string
  type?: string
  helpText?: string
}

export interface PolicyTemplate {
  id?: string
  templateCode: string
  name: string
  description?: string
  category?: string
  applicableTo: string[]
  parameters: TemplateParameter[]
  active: boolean
}

export interface CustomTemplate {
  id: string
  name: string
  ownerActorId: string
  ownerType: string
  sourceTemplateCode?: string
  lastGeneratedPolicyId?: string
  customizedParameters: Record<string, string>
  createdAt?: string
  updatedAt?: string
}

export interface SurchargeItem { code: string; labelFr?: string; labelEn?: string; amountXaf: number; unit?: string }

export interface PricePreview {
  templateCode: string
  totalPriceXaf: number
  basePriceXaf: number
  distanceCostXaf: number
  weightCostXaf: number
  totalSurchargesXaf: number
  appliedSurcharges: SurchargeItem[]
  currency: string
  aboveMinimumPrice: boolean
  minimumPriceXaf: number
}

/** Scénario simulé ; seuls les champs renseignés sont envoyés, le Core complète avec ses valeurs par défaut. */
export interface PreviewScenario {
  distanceKm?: number
  weightKg?: number
  packageType?: string
  priority?: string
  deliveryZoneType?: string
  weatherCondition?: string
  paymentMethod?: string
  timeOfDay?: string
  dayOfWeek?: string
  requiresRefrigeration?: boolean
  declaredValueXaf?: number
}

export type PolicyStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED' | string

export interface BillingPolicy {
  id: string
  name: string
  description?: string
  status: PolicyStatus
  isDefault: boolean
  validFrom?: string
  validTo?: string
  ownerType?: string
  ownerActorId?: string
  fromTemplate: boolean
  templateCode?: string
  createdAt?: string
  updatedAt?: string
}

export interface AppliedTemplate {
  createdPolicyId: string
  templateCode: string
  policyName: string
  policyStatus: string
  customTemplateSaved: boolean
  message?: string
}

/** Le Core renvoie une liste nue ; on accepte aussi les enveloppes (`{data|content:[…]}`), le texte JSON/NDJSON. */
export const asList = (body: any): any[] => extractList(body)

const num = (v: unknown, d = 0) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

export const toTemplate = (d: any): PolicyTemplate => ({
  id: d?.id,
  templateCode: String(d?.templateCode ?? ''),
  name: String(d?.name ?? d?.templateCode ?? ''),
  description: d?.description ?? undefined,
  category: d?.category ?? undefined,
  applicableTo: Array.isArray(d?.applicableTo) ? d.applicableTo.map(String) : [],
  parameters: (Array.isArray(d?.parameters) ? d.parameters : []).map((p: any): TemplateParameter => ({
    key: String(p?.key ?? ''),
    labelFr: String(p?.labelFr ?? p?.key ?? ''),
    labelEn: p?.labelEn,
    defaultValue: String(p?.defaultValue ?? ''),
    minValue: p?.minValue ?? undefined,
    maxValue: p?.maxValue ?? undefined,
    unit: p?.unit ?? undefined,
    type: p?.type ?? undefined,
    helpText: p?.helpText ?? undefined,
  })),
  active: d?.active !== false,
})

const toCustom = (d: any): CustomTemplate => ({
  id: String(d?.id ?? ''),
  name: String(d?.name ?? ''),
  ownerActorId: String(d?.ownerActorId ?? ''),
  ownerType: String(d?.ownerType ?? ''),
  sourceTemplateCode: d?.sourceTemplateCode ?? undefined,
  lastGeneratedPolicyId: d?.lastGeneratedPolicyId ?? undefined,
  customizedParameters: d?.customizedParameters ?? {},
  createdAt: d?.createdAt,
  updatedAt: d?.updatedAt,
})

export const toPolicy = (d: any): BillingPolicy => ({
  id: String(d?.id ?? ''),
  name: String(d?.name ?? ''),
  description: d?.description ?? undefined,
  status: String(d?.status ?? 'DRAFT'),
  isDefault: !!(d?.isDefault ?? d?.default),
  validFrom: d?.validFrom ?? undefined,
  validTo: d?.validTo ?? undefined,
  ownerType: d?.ownerType ?? undefined,
  ownerActorId: d?.ownerActorId ?? undefined,
  fromTemplate: !!(d?.isFromTemplate ?? d?.fromTemplate),
  templateCode: d?.templateCode ?? undefined,
  createdAt: d?.createdAt,
  updatedAt: d?.updatedAt,
})

const toPreview = (d: any): PricePreview => ({
  templateCode: String(d?.templateCode ?? ''),
  totalPriceXaf: num(d?.totalPriceXaf),
  basePriceXaf: num(d?.basePriceXaf),
  distanceCostXaf: num(d?.distanceCostXaf),
  weightCostXaf: num(d?.weightCostXaf),
  totalSurchargesXaf: num(d?.totalSurchargesXaf),
  appliedSurcharges: (Array.isArray(d?.appliedSurcharges) ? d.appliedSurcharges : []).map((s: any): SurchargeItem => ({
    code: String(s?.code ?? ''),
    labelFr: s?.labelFr,
    labelEn: s?.labelEn,
    amountXaf: num(s?.amountXaf),
    unit: s?.unit,
  })),
  currency: String(d?.currency ?? 'XAF'),
  aboveMinimumPrice: d?.aboveMinimumPrice !== false,
  minimumPriceXaf: num(d?.minimumPriceXaf),
})

// ── Catalogue ───────────────────────────────────────────────────────────────

export async function listTemplates(ownerType: PolicyOwnerType = OWNER_TYPE_FREELANCER, category?: string): Promise<PolicyTemplate[]> {
  const res = await apiClient.get(T, { params: { ownerType, ...(category ? { category } : {}) } })
  const list = asList(res.data).map(toTemplate)
  if (list.length === 0 && typeof console !== 'undefined') {
    // Catalogue vide alors que l'appel a réussi : on garde de quoi comprendre ce que le Core a réellement renvoyé.
    const raw = typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
    console.warn(`[billing/templates] 0 modèle reçu pour ${ownerType} (HTTP ${res.status}, ${Array.isArray(res.data) ? 'tableau' : typeof res.data}, ${raw?.length ?? 0} car.) :`, raw?.slice(0, 300))
  }
  return list
}

export async function getTemplate(templateCode: string): Promise<PolicyTemplate> {
  return toTemplate((await apiClient.get(`${T}/${encodeURIComponent(templateCode)}`)).data)
}

/**
 * Message à afficher quand le Core répond 422 : le modèle ne peut pas être chiffré seul (il dépend d'un contexte
 * de réseau, de commission, de fidélité… que ce parcours ne fournit pas). null si ce n'est pas le cas.
 */
export function notApplicableReason(e: any): string | null {
  if (e?.response?.status !== 422) return null
  const d = e.response.data
  return d?.detail || d?.message || d?.error?.message || translate('services.billingtemplatesservice.ce_modele_ne_peut_pas')
}

export async function previewTemplate(
  templateCode: string,
  customizedParameters: Record<string, string>,
  scenario: PreviewScenario = {},
  ownerType: PolicyOwnerType = OWNER_TYPE_FREELANCER,
): Promise<PricePreview> {
  const res = await apiClient.post(`${T}/preview`, { templateCode, ownerType, customizedParameters, ...scenario })
  return toPreview(res.data)
}

export interface ApplyInput {
  templateCode: string
  /** Identifiant utilisateur de l'appelant. */
  ownerActorId: string
  ownerType?: PolicyOwnerType
  policyName?: string
  customizedParameters?: Record<string, string>
  saveAsCustomTemplate?: boolean
  customTemplateName?: string
  fromCustomTemplateId?: string
}

/** Crée une politique en BROUILLON : il faut ensuite l'activer pour qu'elle serve au chiffrage. */
export async function applyTemplate(input: ApplyInput): Promise<AppliedTemplate> {
  const res = await apiClient.post(`${T}/apply`, {
    templateCode: input.templateCode,
    ownerActorId: input.ownerActorId,
    ownerType: input.ownerType ?? OWNER_TYPE_FREELANCER,
    policyName: input.policyName || undefined,
    customizedParameters: input.customizedParameters ?? {},
    saveAsCustomTemplate: !!input.saveAsCustomTemplate,
    customTemplateName: input.customTemplateName || undefined,
    fromCustomTemplateId: input.fromCustomTemplateId || undefined,
  })
  const d = res.data
  return {
    createdPolicyId: String(d?.createdPolicyId ?? ''),
    templateCode: String(d?.templateCode ?? input.templateCode),
    policyName: String(d?.policyName ?? ''),
    policyStatus: String(d?.policyStatus ?? 'DRAFT'),
    customTemplateSaved: !!d?.customTemplateSaved,
    message: d?.message,
  }
}

// ── Modèles personnels ──────────────────────────────────────────────────────

export async function listCustomTemplates(ownerActorId: string): Promise<CustomTemplate[]> {
  const res = await apiClient.get(`${T}/custom`, { params: { ownerActorId } })
  return asList(res.data).map(toCustom)
}

export async function saveCustomTemplate(input: {
  ownerActorId: string
  name: string
  sourceTemplateCode?: string
  customizedParameters: Record<string, string>
  ownerType?: PolicyOwnerType
}): Promise<CustomTemplate> {
  const res = await apiClient.post(`${T}/custom`, {
    ownerActorId: input.ownerActorId,
    ownerType: input.ownerType ?? OWNER_TYPE_FREELANCER,
    name: input.name,
    sourceTemplateCode: input.sourceTemplateCode,
    customizedParameters: input.customizedParameters,
  })
  return toCustom(res.data)
}

export async function renameCustomTemplate(id: string, ownerActorId: string, newName: string): Promise<CustomTemplate> {
  const res = await apiClient.patch(`${T}/custom/${id}/rename`, null, { params: { ownerActorId, newName } })
  return toCustom(res.data)
}

export async function deleteCustomTemplate(id: string, ownerActorId: string): Promise<void> {
  await apiClient.delete(`${T}/custom/${id}`, { params: { ownerActorId } })
}

// ── Politiques de facturation ───────────────────────────────────────────────

/** Politiques dont l'appelant est propriétaire (le Core refuse tout autre identifiant à un non-gestionnaire). */
export async function listPoliciesOf(ownerActorId: string): Promise<BillingPolicy[]> {
  const res = await apiClient.get(`${P}/owner/${ownerActorId}`)
  return asList(res.data).map(toPolicy)
}

/** Toutes les politiques du tenant : réservé à la gestion de la facturation. */
export async function listTenantPolicies(tenantId: string): Promise<BillingPolicy[]> {
  const res = await apiClient.get(P, { params: { tenantId } })
  return asList(res.data).map(toPolicy)
}

export type PolicyAction = 'activate' | 'deactivate' | 'archive'

export async function changePolicyStatus(policyId: string, action: PolicyAction): Promise<BillingPolicy> {
  return toPolicy((await apiClient.patch(`${P}/${policyId}/${action}`)).data)
}

export async function deletePolicy(policyId: string): Promise<void> {
  await apiClient.delete(`${P}/${policyId}`)
}
