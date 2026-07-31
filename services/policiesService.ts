import apiClient from '@/lib/axios'

/**
 * Policies tarifaires gofp : GET/PUT /api/freelancers/{id}/policies
 * Availability / acceptedPackages restent en UI locale (non exposés Core).
 */

export interface CoreFreelancerPricing {
  baseFee?: number
  pricePerKg?: number
  pricePerKm?: number
  pricePerCbm?: number
  fragileSurcharge?: number
  perishableSurcharge?: number
  currency?: string
}

export interface FreelancerPolicies {
  pricing: {
    pricePerKm: number
    pricePerM3: number
    waitFeeEnabled: boolean
    waitFeePerMin?: number
    baseFee?: number
    pricePerKg?: number
    fragileSurcharge?: number
    perishableSurcharge?: number
    currency?: string
  }
  availability: Array<{
    day: string
    start: string
    end: string
    active: boolean
  }>
  acceptedPackages: {
    documents?: boolean
    colisStandard?: boolean
    fragile?: boolean
    volumineux?: boolean
    alimentaire?: boolean
    standard?: boolean
    perishable?: boolean
  }
  weightRange?: { min: number; max: number }
}

const DEFAULT_AVAILABILITY: FreelancerPolicies['availability'] = [
  { day: 'Lundi', start: '08:00', end: '18:00', active: true },
  { day: 'Mardi', start: '08:00', end: '18:00', active: true },
  { day: 'Mercredi', start: '08:00', end: '18:00', active: true },
  { day: 'Jeudi', start: '08:00', end: '18:00', active: true },
  { day: 'Vendredi', start: '08:00', end: '18:00', active: true },
  { day: 'Samedi', start: '09:00', end: '13:00', active: false },
  { day: 'Dimanche', start: '09:00', end: '13:00', active: false },
]

function coreToUi(core: CoreFreelancerPricing, prev?: FreelancerPolicies): FreelancerPolicies {
  return {
    pricing: {
      pricePerKm: core.pricePerKm ?? prev?.pricing.pricePerKm ?? 50,
      pricePerM3: core.pricePerCbm ?? prev?.pricing.pricePerM3 ?? 0,
      waitFeeEnabled: prev?.pricing.waitFeeEnabled ?? false,
      waitFeePerMin: prev?.pricing.waitFeePerMin,
      baseFee: core.baseFee ?? 500,
      pricePerKg: core.pricePerKg ?? 100,
      fragileSurcharge: core.fragileSurcharge ?? 200,
      perishableSurcharge: core.perishableSurcharge ?? 300,
      currency: core.currency ?? 'XAF',
    },
    availability: prev?.availability ?? DEFAULT_AVAILABILITY,
    acceptedPackages: prev?.acceptedPackages ?? {
      documents: true,
      colisStandard: true,
      fragile: false,
      volumineux: false,
      alimentaire: false,
    },
    weightRange: prev?.weightRange,
  }
}

function uiToCore(policies: FreelancerPolicies): CoreFreelancerPricing {
  return {
    baseFee: policies.pricing.baseFee ?? 500,
    pricePerKg: policies.pricing.pricePerKg ?? 100,
    pricePerKm: policies.pricing.pricePerKm,
    pricePerCbm: policies.pricing.pricePerM3,
    fragileSurcharge: policies.pricing.fragileSurcharge ?? 200,
    perishableSurcharge: policies.pricing.perishableSurcharge ?? 300,
    currency: policies.pricing.currency ?? 'XAF',
  }
}

export async function getPolicies(deliveryPersonId: string): Promise<FreelancerPolicies> {
  try {
    const res = await apiClient.get<CoreFreelancerPricing>(
      `/api/freelancers/${deliveryPersonId}/policies`,
    )
    return coreToUi(res.data || {})
  } catch (err: any) {
    if (err?.response?.status === 404) {
      return coreToUi({
        baseFee: 500,
        pricePerKg: 100,
        pricePerKm: 50,
        pricePerCbm: 0,
        fragileSurcharge: 200,
        perishableSurcharge: 300,
        currency: 'XAF',
      })
    }
    throw err
  }
}

export async function updatePolicies(
  deliveryPersonId: string,
  policies: FreelancerPolicies,
): Promise<FreelancerPolicies> {
  const res = await apiClient.put<CoreFreelancerPricing>(
    `/api/freelancers/${deliveryPersonId}/policies`,
    uiToCore(policies),
  )
  return coreToUi(res.data || uiToCore(policies), policies)
}

export async function calculateFreelancerPrice(
  freelancerId: string,
  body: Record<string, unknown>,
) {
  const res = await apiClient.post(`/api/pricing/calculate/freelancer/${freelancerId}`, body)
  return res.data
}
