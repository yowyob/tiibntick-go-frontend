import { CENTRAL_AFRICA_COUNTRIES, ALL_DIAL_CODES } from '@/lib/centralAfricaData'
import type { RecipientDesignation } from '@/lib/recipient'

/**
 * « Envoyer un colis » : un seul parcours, deux manières de trouver le livreur (modes d'une annonce, pas des comptes) :
 *  - `go`         : le client laisse la grille TiiBnTick fixer le prix ; les livreurs proches répondent « partant »
 *                   (Core : besoin de livraison `POST /api/delivery-needs`, pricingMode FIXED_PRICE) ;
 *  - `freelancer` : le client demande un devis ; chaque livreur propose son prix et le client choisit
 *                   (Core : annonce `POST /api/announcements`, pricingMode QUOTE_REQUEST).
 */
export type SendMode = 'go' | 'freelancer'

export type PaymentChoice = 'cash' | 'mobile' | 'recipient'

/** Véhicules proposables (valeurs du Core, cf. `requiredVehicleFrom`). */
export const VEHICLES = ['MOTORBIKE', 'BIKE', 'CAR', 'TRUCK'] as const
export type Vehicle = (typeof VEHICLES)[number]

export interface PlaceDraft {
  country: string // clé de lib/centralAfricaData (« cameroun »)
  region: string // clé de région
  city: string
  /** Quartier (fourni par la recherche d'adresse du Core). */
  district: string
  street: string
  landmark: string
  latitude?: number
  longitude?: number
}

export interface PartyDraft {
  firstName: string
  lastName: string
  phone: string
  email: string
  place: PlaceDraft
}

export interface ParcelDraft {
  designation: string
  description: string
  weightKg: string
  /** Valeur déclarée (XAF), facultative ; au-delà d'un seuil réglé par l'administrateur, une identité vérifiée est exigée. */
  declaredValue: string
  lengthCm: string
  widthCm: string
  heightCm: string
  fragile: boolean
  perishable: boolean
  /** Photo réduite (data URL JPEG), facultative. */
  photo: string | null
  vehicles: Vehicle[]
}

export interface SendDraft {
  mode: SendMode | null
  sender: PartyDraft
  recipient: PartyDraft
  /** Mode du destinataire (mode Go seulement : le Core ne connaît pas de mode pour une annonce Freelancer). */
  designation: RecipientDesignation
  parcel: ParcelDraft
  relayId?: string
  payment: PaymentChoice
  /** Signature du bordereau (data URL), facultative. */
  signature: string | null
}

export const STEPS = ['mode', 'sender', 'recipient', 'parcel', 'review'] as const
export type StepId = (typeof STEPS)[number]

export const emptyPlace = (country = 'cameroun'): PlaceDraft => {
  const c = CENTRAL_AFRICA_COUNTRIES[country] ?? CENTRAL_AFRICA_COUNTRIES.cameroun
  return { country, region: c.defaultRegion, city: c.defaultCity, district: '', street: '', landmark: '' }
}

export const emptyParty = (country?: string): PartyDraft => ({ firstName: '', lastName: '', phone: '', email: '', place: emptyPlace(country) })

export const emptyParcel = (): ParcelDraft => ({
  designation: '', description: '', weightKg: '', declaredValue: '', lengthCm: '', widthCm: '', heightCm: '', fragile: false, perishable: false, photo: null, vehicles: [],
})

export const emptyDesignationDraft = (language: 'fr' | 'en' = 'fr'): RecipientDesignation => ({ mode: null, account: null, revealAt: '', giftMessage: '', language })

export const emptyDraft = (country?: string, language: 'fr' | 'en' = 'fr'): SendDraft => ({
  mode: null,
  sender: emptyParty(country),
  recipient: emptyParty(country),
  designation: emptyDesignationDraft(language),
  parcel: emptyParcel(),
  payment: 'cash',
  signature: null,
})

export const dialCodeOf = (country: string): string => ALL_DIAL_CODES.find((c) => c.key === country)?.dialCode ?? '+237'

/** Nom lisible du pays et de la région (le Core stocke du texte, pas nos clés). */
export const countryName = (key: string) => CENTRAL_AFRICA_COUNTRIES[key]?.name ?? key
export const regionName = (country: string, region: string) => CENTRAL_AFRICA_COUNTRIES[country]?.regions[region]?.name ?? region
