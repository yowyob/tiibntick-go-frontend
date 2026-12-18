import apiClient from '@/lib/axios'

/**
 * Règles du langage de tarification (tnt-billing-dsl) : /api/v1/billing/dsl.
 * La gestion des règles et l'évaluation sont réservées à la gestion de la facturation (billing:write) ;
 * la validation de syntaxe est ouverte à tout utilisateur connecté.
 */
const D = '/api/v1/billing/dsl'

export interface DslRule {
  id: string
  name: string
  description?: string
  conditionExpression: string
  actionExpression: string
  priority: number
  active: boolean
  policyId: string
  createdAt?: string
  updatedAt?: string
}

export interface DslRuleInput {
  name: string
  description?: string
  conditionExpression: string
  actionExpression: string
  priority?: number
  active?: boolean
  policyId: string
}

export interface DslValidationError { message?: string; line?: number; column?: number; [k: string]: unknown }
export interface DslValidation { valid: boolean; errors: DslValidationError[] }

export interface MoneyDto { amount: number; currency: string }
export interface DslEvaluation {
  basePrice?: MoneyDto
  perKmTotal?: MoneyDto
  perKgTotal?: MoneyDto
  surcharges: MoneyDto[]
  discounts: MoneyDto[]
  finalPrice?: MoneyDto
  matchedRuleCount: number
  appliedRules: Array<{ ruleId?: string; ruleName: string; priority: number; delta?: MoneyDto; priceAfter?: MoneyDto }>
}

/** Contexte de la simulation ; seuls `policyId`, `weightKg` et `distanceKm` sont obligatoires. */
export interface DslEvaluateInput {
  policyId: string
  weightKg: number
  distanceKm: number
  packageTypes?: string[]
  priority?: string
  timeOfDay?: string
  weatherCondition?: string
  deliveryZoneType?: string
  paymentMethod?: string
  dayOfWeek?: string
  declaredValue?: number
  requiresRefrigeration?: boolean
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

const money = (m: any): MoneyDto | undefined => (m ? { amount: num(m.amount), currency: String(m.currency ?? 'XAF') } : undefined)

const toRule = (d: any): DslRule => ({
  id: String(d?.id ?? ''),
  name: String(d?.name ?? ''),
  description: d?.description ?? undefined,
  conditionExpression: String(d?.conditionExpression ?? ''),
  actionExpression: String(d?.actionExpression ?? ''),
  priority: num(d?.priority),
  active: !!d?.active,
  policyId: String(d?.policyId ?? ''),
  createdAt: d?.createdAt,
  updatedAt: d?.updatedAt,
})

export async function listRules(policyId: string): Promise<DslRule[]> {
  const res = await apiClient.get(`${D}/policies/${policyId}/rules`)
  return (Array.isArray(res.data) ? res.data : []).map(toRule)
}

// Le tenant vient du jeton ; le Core exige quand même le champ dans le corps et le compare au jeton.
export async function createRule(input: DslRuleInput, tenantId: string): Promise<DslRule> {
  const res = await apiClient.post(`${D}/rules`, { ...input, tenantId })
  return toRule(res.data)
}

export async function updateRule(ruleId: string, input: DslRuleInput, tenantId: string): Promise<DslRule> {
  const res = await apiClient.put(`${D}/rules/${ruleId}`, { ...input, tenantId })
  return toRule(res.data)
}

export async function setRuleActive(ruleId: string, active: boolean): Promise<DslRule> {
  return toRule((await apiClient.patch(`${D}/rules/${ruleId}/${active ? 'activate' : 'deactivate'}`)).data)
}

export async function deleteRule(ruleId: string): Promise<void> {
  await apiClient.delete(`${D}/rules/${ruleId}`)
}

export async function validateExpression(expression: string): Promise<DslValidation> {
  const res = await apiClient.post(`${D}/validate`, { expression })
  return { valid: !!res.data?.valid, errors: Array.isArray(res.data?.errors) ? res.data.errors : [] }
}

export async function evaluatePolicy(input: DslEvaluateInput, tenantId: string): Promise<DslEvaluation> {
  const res = await apiClient.post(`${D}/evaluate`, { ...input, tenantId })
  const d = res.data ?? {}
  return {
    basePrice: money(d.basePrice),
    perKmTotal: money(d.perKmTotal),
    perKgTotal: money(d.perKgTotal),
    surcharges: (d.surcharges ?? []).map(money).filter(Boolean) as MoneyDto[],
    discounts: (d.discounts ?? []).map(money).filter(Boolean) as MoneyDto[],
    finalPrice: money(d.finalPrice),
    matchedRuleCount: num(d.matchedRuleCount),
    appliedRules: (d.appliedRules ?? []).map((r: any) => ({
      ruleId: r.ruleId ?? undefined,
      ruleName: String(r.ruleName ?? ''),
      priority: num(r.priority),
      delta: money(r.delta),
      priceAfter: money(r.priceAfter),
    })),
  }
}
