/**
 * Statuts d'une livraison tels que le Core les publie (DeliveryStateMachine, décisions D-066 à D-081 et D-192).
 *
 *   CREATED → ASSIGNED → PICKED_UP → IN_TRANSIT → [AT_RELAY_HUB] → OUT_FOR_DELIVERY → DELIVERED
 *   un échec de remise passe par DELIVERY_ATTEMPT_FAILED (nouvel essai possible) puis FAILED au-delà du maximum ;
 *   un incident passe par INCIDENT_REPORTED, PAUSED_BY_INCIDENT et INCIDENT_HANDOVER, puis revient à l'état d'avant.
 *
 * `AT_RELAY_POINT` est l'ancien nom de `AT_RELAY_HUB`, `TIMED_OUT` et `SLA_BREACHED` ne sont plus des états (le Core
 * publie des alertes de retard à la place) : on les lit encore pour d'anciennes données mais on ne les produit plus.
 */
export const DELIVERY_STATUSES = [
  'CREATED',
  'ASSIGNED',
  'PICKED_UP',
  'IN_TRANSIT',
  'AT_RELAY_HUB',
  'OUT_FOR_DELIVERY',
  'DELIVERY_ATTEMPT_FAILED',
  'DELIVERED',
  'FAILED',
  'CANCELLED',
  'INCIDENT_REPORTED',
  'PAUSED_BY_INCIDENT',
  'INCIDENT_HANDOVER',
] as const

export type CoreDeliveryStatus = (typeof DELIVERY_STATUSES)[number]

/** Anciens noms ou états retirés, lus tels quels pour ne pas casser l'affichage d'anciennes livraisons. */
export const LEGACY_STATUSES = ['AT_RELAY_POINT', 'TIMED_OUT', 'SLA_BREACHED'] as const

/** Livraison terminée : plus aucune action possible. */
export const TERMINAL_STATUSES: readonly string[] = ['DELIVERED', 'FAILED', 'CANCELLED', 'TIMED_OUT']

/** Livraison arrêtée ou ralentie par un incident : le livreur passe par le support, pas par le cycle normal. */
export const INCIDENT_STATUSES: readonly string[] = ['INCIDENT_REPORTED', 'PAUSED_BY_INCIDENT', 'INCIDENT_HANDOVER']

/** Ramène un statut reçu (casse libre, ancien nom) au vocabulaire courant du Core. `''` si absent. */
export function canonicalStatus(raw: unknown): string {
  const s = String(raw ?? '').trim().toUpperCase()
  if (s === 'AT_RELAY_POINT') return 'AT_RELAY_HUB'
  return s
}

export function isTerminalStatus(raw: unknown): boolean {
  return TERMINAL_STATUSES.includes(canonicalStatus(raw))
}

export function isIncidentStatus(raw: unknown): boolean {
  return INCIDENT_STATUSES.includes(canonicalStatus(raw))
}

/** Encore à faire (ni terminée, ni encore sans livreur). */
export function isActiveStatus(raw: unknown): boolean {
  const s = canonicalStatus(raw)
  return s !== '' && !isTerminalStatus(s) && s !== 'CREATED' && s !== 'SLA_BREACHED'
}

/**
 * Motifs d'une tentative de remise échouée que le Core accepte (`DeliveryFailureReason`, codes `CLIENT_*`).
 * Un texte libre est refusé (400) : le Core compte les tentatives et décide du retour sur le code.
 */
export const ATTEMPT_FAILURE_REASONS = [
  'CLIENT_ABSENT_AT_DELIVERY',
  'CLIENT_PHONE_UNREACHABLE',
  'CLIENT_WRONG_ADDRESS',
  'CLIENT_INCOMPLETE_ADDRESS',
  'CLIENT_BUILDING_ACCESS_BLOCKED',
  'CLIENT_REFUSED_OTP_VALIDATION',
  'CLIENT_REFUSED_RECEPTION',
] as const

export type AttemptFailureReason = (typeof ATTEMPT_FAILURE_REASONS)[number]

/** Un refus du destinataire n'ouvre pas de nouvel essai : le Core lance directement le retour du colis. */
export const FINAL_ATTEMPT_REASONS: readonly string[] = ['CLIENT_REFUSED_RECEPTION']

/**
 * États du COLIS (`ParcelStatus`) qui n'existent pas côté livraison. Le flux de suivi par code de suivi
 * (`/realtime/sse/tracking/{code}`) est alimenté par `tnt.parcel.events` (décision D-137) : il publie donc ces états,
 * pas seulement ceux de la livraison.
 */
export const PARCEL_ONLY_STATUSES = [
  'DELIVERY_FAILED',
  'UNDER_DISPUTE',
  'RETURN_REQUESTED',
  'RETURN_IN_TRANSIT',
  'RETURNED',
  'LOST',
  'DAMAGED',
] as const

/** Suivi terminé : le flux ne doit plus faire reculer l'affichage. */
export const TRACKING_FINAL_STATUSES: readonly string[] = ['DELIVERED', 'CANCELLED', 'FAILED', 'RETURNED', 'LOST']

export function isTrackingFinal(raw: unknown): boolean {
  return TRACKING_FINAL_STATUSES.includes(canonicalStatus(raw))
}
