import { translate, lazyValue } from '@/lib/i18n/global'
import apiClient from '@/lib/axios'

/**
 * Politiques d'un livreur, stockées dans le Core :
 *  - tarification  : GET/PUT /api/freelancers/{id}/policies    (politique de facturation du moteur billing)
 *  - éligibilité   : GET/PUT /api/freelancers/{id}/eligibility (disponibilités, colis acceptés, plage de poids)
 *
 * `{id}` est l'identifiant du profil livreur (deliveryPersonId). Le Core applique l'éligibilité au matching
 * (un livreur qui ne travaille pas le jour demandé, ou n'accepte pas le colis, n'est pas proposé).
 */

// ── Tarification ────────────────────────────────────────────────────────────

export interface CoreFreelancerPricing {
  baseFee?: number
  pricePerKg?: number
  pricePerKm?: number
  pricePerCbm?: number
  fragileSurcharge?: number
  perishableSurcharge?: number
  waitingFeePerMinute?: number
  currency?: string
  /** Politique de facturation qui porte cette grille (lecture seule). */
  policyId?: string
  /** D'où vient la grille : politique billing, ancienne table, ou valeurs par défaut de la plateforme. */
  source?: string
}

export interface FreelancerPricing {
  baseFee: number
  pricePerKg: number
  pricePerKm: number
  pricePerM3: number
  fragileSurcharge: number
  perishableSurcharge: number
  waitFeeEnabled: boolean
  waitFeePerMin: number
  currency: string
  policyId?: string
  source?: string
}

export const DEFAULT_PRICING: FreelancerPricing = {
  baseFee: 500,
  pricePerKg: 100,
  pricePerKm: 50,
  pricePerM3: 0,
  fragileSurcharge: 200,
  perishableSurcharge: 300,
  waitFeeEnabled: false,
  waitFeePerMin: 0,
  currency: 'XAF',
}

export function pricingFromCore(core: CoreFreelancerPricing | null | undefined): FreelancerPricing {
  const c = core ?? {}
  const wait = Number(c.waitingFeePerMinute ?? 0)
  return {
    baseFee: c.baseFee ?? DEFAULT_PRICING.baseFee,
    pricePerKg: c.pricePerKg ?? DEFAULT_PRICING.pricePerKg,
    pricePerKm: c.pricePerKm ?? DEFAULT_PRICING.pricePerKm,
    pricePerM3: c.pricePerCbm ?? DEFAULT_PRICING.pricePerM3,
    fragileSurcharge: c.fragileSurcharge ?? DEFAULT_PRICING.fragileSurcharge,
    perishableSurcharge: c.perishableSurcharge ?? DEFAULT_PRICING.perishableSurcharge,
    waitFeeEnabled: wait > 0,
    waitFeePerMin: wait,
    currency: !c.currency || c.currency === 'FCFA' ? 'XAF' : c.currency,
    policyId: c.policyId,
    source: c.source,
  }
}

export function pricingToCore(p: FreelancerPricing): CoreFreelancerPricing {
  return {
    baseFee: p.baseFee,
    pricePerKg: p.pricePerKg,
    pricePerKm: p.pricePerKm,
    pricePerCbm: p.pricePerM3,
    fragileSurcharge: p.fragileSurcharge,
    perishableSurcharge: p.perishableSurcharge,
    // Désactiver les frais d'attente = tarif 0 (le Core n'a pas de bascule séparée).
    waitingFeePerMinute: p.waitFeeEnabled ? p.waitFeePerMin : 0,
    currency: p.currency,
  }
}

/** 404 = aucune politique enregistrée : on part de la grille par défaut de la plateforme. */
export async function getPricing(deliveryPersonId: string): Promise<FreelancerPricing> {
  try {
    const res = await apiClient.get<CoreFreelancerPricing>(`/api/freelancers/${deliveryPersonId}/policies`)
    return pricingFromCore(res.data)
  } catch (err: any) {
    if (err?.response?.status === 404) return { ...DEFAULT_PRICING, source: 'PLATFORM_DEFAULT' }
    throw err
  }
}

export async function updatePricing(deliveryPersonId: string, pricing: FreelancerPricing): Promise<FreelancerPricing> {
  const res = await apiClient.put<CoreFreelancerPricing>(
    `/api/freelancers/${deliveryPersonId}/policies`,
    pricingToCore(pricing),
  )
  return pricingFromCore(res.data)
}

// ── Éligibilité (disponibilités, colis acceptés, poids) ──────────────────────

export const DAYS = lazyValue(() => ([
  { code: 'MONDAY', label: translate('services.policiesservice.lundi') },
  { code: 'TUESDAY', label: translate('services.policiesservice.mardi') },
  { code: 'WEDNESDAY', label: translate('services.policiesservice.mercredi') },
  { code: 'THURSDAY', label: translate('services.policiesservice.jeudi') },
  { code: 'FRIDAY', label: translate('services.policiesservice.vendredi') },
  { code: 'SATURDAY', label: translate('services.policiesservice.samedi') },
  { code: 'SUNDAY', label: translate('services.policiesservice.dimanche') },
] as const))

export type DayCode = (typeof DAYS)[number]['code']

/** Le nom du jour se lit au moment de l'affichage (`dayLabel`) : fixé ici, il resterait la clé brute tant que les textes ne sont pas arrivés. */
export interface AvailabilitySlot { day: DayCode; start: string; end: string; active: boolean }

export const dayLabel = (day: DayCode): string => DAYS.find((d) => d.code === day)?.label ?? day

/**
 * Types de colis que le matching du Core sait refuser ou accepter :
 * un colis fragile exige FRAGILE, un colis périssable PERISHABLE, tout autre colis STANDARD ou DOCUMENT.
 */
export const PACKAGE_CODES = lazyValue(() => {
  return (
([
  { code: 'STANDARD', label: 'Standard' },
  { code: 'DOCUMENT', label: 'Documents' },
  { code: 'FRAGILE', label: translate('expedition.formulairecolisexpedition.fragile') },
  { code: 'PERISHABLE', label: translate('services.policiesservice.perissable_alimentaire') },
] as const)
  )
})

export type PackageCode = (typeof PACKAGE_CODES)[number]['code']

export interface FreelancerEligibility {
  availability: AvailabilitySlot[]
  acceptedPackages: PackageCode[]
  /** null = pas de borne. */
  minWeightKg: number | null
  maxWeightKg: number | null
}

interface CoreEligibility {
  availability?: Array<{ day: string; start: string; end: string; active: boolean }>
  acceptedPackages?: string[]
  minWeightKg?: number | null
  maxWeightKg?: number | null
}

const DEFAULT_HOURS: Record<DayCode, { start: string; end: string; active: boolean }> = {
  MONDAY: { start: '08:00', end: '18:00', active: true },
  TUESDAY: { start: '08:00', end: '18:00', active: true },
  WEDNESDAY: { start: '08:00', end: '18:00', active: true },
  THURSDAY: { start: '08:00', end: '18:00', active: true },
  FRIDAY: { start: '08:00', end: '18:00', active: true },
  SATURDAY: { start: '09:00', end: '13:00', active: false },
  SUNDAY: { start: '09:00', end: '13:00', active: false },
}

export const DEFAULT_ELIGIBILITY: FreelancerEligibility = {
  availability: DAYS.map((d) => ({ day: d.code, ...DEFAULT_HOURS[d.code] })),
  acceptedPackages: ['STANDARD', 'DOCUMENT'],
  minWeightKg: null,
  maxWeightKg: null,
}

const KNOWN_PACKAGES = new Set<string>(PACKAGE_CODES.map((p) => p.code))

export function eligibilityFromCore(core: CoreEligibility | null | undefined): FreelancerEligibility {
  if (!core) return structuredClone(DEFAULT_ELIGIBILITY)
  const byDay = new Map((core.availability ?? []).map((s) => [s.day, s]))
  return {
    // Tous les jours sont toujours listés ; un jour absent du Core garde ses horaires par défaut.
    availability: DAYS.map((d) => {
      const s = byDay.get(d.code)
      return s
        ? { day: d.code, start: s.start, end: s.end, active: !!s.active }
        : { day: d.code, ...DEFAULT_HOURS[d.code], active: byDay.size ? false : DEFAULT_HOURS[d.code].active }
    }),
    acceptedPackages: (core.acceptedPackages ?? DEFAULT_ELIGIBILITY.acceptedPackages)
      .map((c) => String(c).toUpperCase())
      .filter((c): c is PackageCode => KNOWN_PACKAGES.has(c)),
    minWeightKg: core.minWeightKg ?? null,
    maxWeightKg: core.maxWeightKg ?? null,
  }
}

export function eligibilityToCore(e: FreelancerEligibility): CoreEligibility {
  return {
    availability: e.availability.map((s) => ({ day: s.day, start: s.start, end: s.end, active: s.active })),
    acceptedPackages: e.acceptedPackages,
    minWeightKg: e.minWeightKg,
    maxWeightKg: e.maxWeightKg,
  }
}

/** 404 = rien d'enregistré : le livreur est éligible partout (valeurs par défaut affichées). */
export async function getEligibility(deliveryPersonId: string): Promise<FreelancerEligibility> {
  try {
    const res = await apiClient.get<CoreEligibility>(`/api/freelancers/${deliveryPersonId}/eligibility`)
    return eligibilityFromCore(res.data)
  } catch (err: any) {
    if (err?.response?.status === 404) return structuredClone(DEFAULT_ELIGIBILITY)
    throw err
  }
}

export async function updateEligibility(
  deliveryPersonId: string,
  eligibility: FreelancerEligibility,
): Promise<FreelancerEligibility> {
  const res = await apiClient.put<CoreEligibility>(
    `/api/freelancers/${deliveryPersonId}/eligibility`,
    eligibilityToCore(eligibility),
  )
  return eligibilityFromCore(res.data)
}

// ── Devis ───────────────────────────────────────────────────────────────────

export async function calculateFreelancerPrice(freelancerId: string, body: Record<string, unknown>) {
  const res = await apiClient.post(`/api/pricing/calculate/freelancer/${freelancerId}`, body)
  return res.data
}
