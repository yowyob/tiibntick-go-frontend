import apiClient from '@/lib/axios'

/**
 * Véhicule personnel du livreur et disponibilité (Core gofp) :
 *   GET/PUT /api/v1/gofp/freelancer-profiles/me/vehicle         véhicule (capacité en kg obligatoire à l'écriture)
 *   POST    /api/v1/gofp/freelancer-profiles/me/vehicle/photos   photo (4 au plus)
 *   GET/PUT /api/v1/gofp/freelancer-profiles/me/availability     AVAILABLE | PAUSED
 */
const BASE = '/api/v1/gofp/freelancer-profiles/me'

/** Catégories acceptées par le Core ; le type précis (SCOOTER, VAN…) est conservé côté Core. */
export const VEHICLE_TYPES = ['moto', 'tricycle', 'taxi', 'camion', 'bus'] as const
export type VehicleType = (typeof VEHICLE_TYPES)[number]

export const TRUNK_UNITS = ['cm', 'm', 'mm', 'in'] as const
export type TrunkUnit = (typeof TRUNK_UNITS)[number]

export interface CourierVehicle {
  vehicleType?: string
  category?: string
  plateNumber?: string
  /** `null` tant que le livreur n'a pas (re)déclaré son véhicule : il doit alors saisir la capacité. */
  maxCapacityKg: number | null
  photoUrls: string[]
  trunkLength: number | null
  trunkWidth: number | null
  trunkHeight: number | null
  trunkDimensionUnit: string | null
}

export interface CourierVehicleInput {
  vehicleType: string
  plateNumber: string
  maxCapacityKg: number
  /** Les trois dimensions ensemble, ou aucune. */
  trunk?: { length: number; width: number; height: number; unit?: TrunkUnit }
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : v == null || v === '' ? NaN : Number(v)
  return Number.isFinite(n) ? n : null
}

/**
 * Le Core renvoie les photos sous forme de chemin relatif (`/uploads/images/vehicule_….jpg`), servi publiquement par le Core
 * lui-même. Le navigateur le demanderait à Next (404) : on le fait passer par la passerelle, qui le relaie au Core.
 * Une URL absolue (autre stockage) est laissée telle quelle.
 */
export function coreFileUrl(url: string): string {
  if (/^(https?:)?\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) return url
  if (url.startsWith('/api/core-gateway/')) return url
  return `/api/core-gateway${url.startsWith('/') ? '' : '/'}${url}`
}

export function normalizeVehicle(raw: any): CourierVehicle {
  return {
    vehicleType: raw?.vehicleType ?? undefined,
    category: raw?.category ?? undefined,
    plateNumber: raw?.plateNumber ?? undefined,
    maxCapacityKg: num(raw?.maxCapacityKg),
    photoUrls: Array.isArray(raw?.photoUrls) ? raw.photoUrls.map(String).filter(Boolean).map(coreFileUrl) : [],
    trunkLength: num(raw?.trunkLength),
    trunkWidth: num(raw?.trunkWidth),
    trunkHeight: num(raw?.trunkHeight),
    trunkDimensionUnit: raw?.trunkDimensionUnit ?? null,
  }
}

/** Un véhicule est « à compléter » tant que sa capacité est inconnue (véhicules saisis avant la migration du Core). */
export const needsCapacity = (v: CourierVehicle | null | undefined): boolean => !v || v.maxCapacityKg == null

/** Erreurs de saisie détectées avant l'envoi (le Core refuse de toute façon avec 400). */
export function validateVehicle(input: Omit<Partial<CourierVehicleInput>, 'trunk'> & { trunk?: Partial<NonNullable<CourierVehicleInput['trunk']>> }): string[] {
  const errors: string[] = []
  if (!input.vehicleType) errors.push('vehicleType')
  if (!input.plateNumber || !/^[A-Za-z0-9][A-Za-z0-9 -]{1,18}[A-Za-z0-9]$/.test(input.plateNumber.trim())) errors.push('plateNumber')
  if (!(typeof input.maxCapacityKg === 'number' && input.maxCapacityKg > 0)) errors.push('maxCapacityKg')
  const t = input.trunk
  if (t) {
    const dims = [t.length, t.width, t.height]
    const some = dims.some((d) => d != null && !Number.isNaN(d as number))
    if (some && !dims.every((d) => typeof d === 'number' && d > 0)) errors.push('trunk')
  }
  return errors
}

export async function getMyVehicle(): Promise<CourierVehicle | null> {
  try {
    const res = await apiClient.get(`${BASE}/vehicle`)
    return normalizeVehicle(res.data)
  } catch (e: any) {
    if (e?.response?.status === 404) return null
    throw e
  }
}

export async function saveMyVehicle(input: CourierVehicleInput): Promise<CourierVehicle> {
  const body: Record<string, unknown> = {
    vehicleType: input.vehicleType,
    plateNumber: input.plateNumber.trim().toUpperCase(),
    maxCapacityKg: input.maxCapacityKg,
  }
  if (input.trunk) {
    body.trunkLength = input.trunk.length
    body.trunkWidth = input.trunk.width
    body.trunkHeight = input.trunk.height
    body.trunkDimensionUnit = input.trunk.unit ?? 'cm'
  }
  const res = await apiClient.put(`${BASE}/vehicle`, body)
  return normalizeVehicle(res.data)
}

/** Ajoute une photo du véhicule (4 au plus) ; `reset` remplace les photos existantes. */
export async function addVehiclePhoto(file: File, reset = false): Promise<CourierVehicle> {
  const form = new FormData()
  form.append('file', file)
  const res = await apiClient.post(`${BASE}/vehicle/photos`, form, { params: reset ? { reset: true } : undefined })
  return normalizeVehicle(res.data)
}

export type Availability = 'AVAILABLE' | 'PAUSED'

export async function getMyAvailability(): Promise<Availability> {
  const res = await apiClient.get(`${BASE}/availability`)
  return String(res.data?.status).toUpperCase() === 'PAUSED' ? 'PAUSED' : 'AVAILABLE'
}

export async function setMyAvailability(status: Availability): Promise<Availability> {
  const res = await apiClient.put(`${BASE}/availability`, { status })
  return String(res.data?.status).toUpperCase() === 'PAUSED' ? 'PAUSED' : 'AVAILABLE'
}
