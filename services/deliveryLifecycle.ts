import { translate, lazyValue } from '@/lib/i18n/global'
import apiClient from '@/lib/axios'
import { coreErrorText } from '@/lib/client/errors'
import { getAnnouncementById, type AnnouncementResponseDTO } from '@/services/announcementService'
import type { HandoverCodeKind } from '@/lib/parcelCodes'
import {
  DELIVERY_STATUSES,
  LEGACY_STATUSES,
  TERMINAL_STATUSES,
  canonicalStatus,
  isActiveStatus,
  type CoreDeliveryStatus,
} from '@/lib/deliveryStatus'

/**
 * Cycle de vie d'une livraison côté Core (gofp) :
 *   GET   /api/v1/deliveries/freelancer/{freelancerId}   livraisons du livreur
 *   GET   /api/v1/deliveries/{id}                         détail
 *   PATCH /api/v1/deliveries/{id}/status                  voir `driverSteps`
 *
 * Les statuts et leurs transitions sont ceux de la machine d'états du Core (`lib/deliveryStatus.ts`).
 */
export type DeliveryStatus = CoreDeliveryStatus | (typeof LEGACY_STATUSES)[number]

export interface CoreDelivery {
  id: string
  announcementId?: string
  freelancerId?: string
  status: DeliveryStatus | string
  tarif: number
  urgency?: string
  distanceKm?: number
  duration?: number
  title: string
  trackingCode?: string
  freelancerName?: string
  freelancerPhone?: string
  createdAt?: string
  updatedAt?: string
}

/** Livraison enrichie de son annonce (adresses, colis, destinataire). */
export interface DriverDelivery {
  delivery: CoreDelivery
  announcement?: AnnouncementResponseDTO
}

export const STATUS_LABEL: Record<string, string> = lazyValue(() => ({
  CREATED: translate('services.deliverylifecycle.status_created'),
  ASSIGNED: translate('services.deliverylifecycle.a_recuperer'),
  PICKED_UP: translate('livraison.id.suivi.colis_recupere'),
  IN_TRANSIT: translate('livraison.id.suivi.en_route'),
  AT_RELAY_HUB: translate('livraison.id.suivi.au_point_relais'),
  AT_RELAY_POINT: translate('livraison.id.suivi.au_point_relais'),
  OUT_FOR_DELIVERY: translate('services.deliverylifecycle.status_out_for_delivery'),
  DELIVERY_ATTEMPT_FAILED: translate('services.deliverylifecycle.status_attempt_failed'),
  DELIVERED: translate('services.deliverylifecycle.livree'),
  FAILED: translate('support.supporthub.echec'),
  CANCELLED: translate('livraison.id.suivi.annulee'),
  INCIDENT_REPORTED: translate('services.deliverylifecycle.status_incident_reported'),
  PAUSED_BY_INCIDENT: translate('livraison.id.suivi.suspendue_incident'),
  INCIDENT_HANDOVER: translate('services.deliverylifecycle.status_incident_handover'),
  TIMED_OUT: translate('livraison.id.suivi.delai_depasse'),
  SLA_BREACHED: translate('services.deliverylifecycle.delai_contractuel_depasse'),
}))

/** Statuts où la livraison est encore à faire (livreur affecté, pas terminée). */
export const ACTIVE_STATUSES: string[] = DELIVERY_STATUSES.filter((s) => isActiveStatus(s))
/** Statuts finaux (y compris les anciens `TIMED_OUT`). */
export const FINISHED_STATUSES: string[] = [...TERMINAL_STATUSES]

export { isActiveStatus }

/**
 * Une action que le livreur peut déclencher sur une livraison.
 * Le Core exige un code à 6 chiffres : de retrait pour PICKED_UP (remis par l'expéditeur), de livraison pour DELIVERED
 * en remise directe (remis par le destinataire), de dépôt pour AT_RELAY_HUB et de sortie pour reprendre le colis d'un
 * relais (les deux tenus par le guichet). Un échec de remise doit porter un motif `CLIENT_*` ; un dépôt au relais, le
 * relais choisi par l'expéditeur.
 */
export interface DriverStep {
  to: DeliveryStatus
  label: string
  needsCode?: boolean
  /** Quel code est demandé : sert au libellé de la saisie et au suivi des essais. */
  codeKind?: HandoverCodeKind
  codeFrom?: string
  /** Demande un motif d'échec parmi `ATTEMPT_FAILURE_REASONS`. */
  needsReason?: boolean
  /** Point relais (profil ou hub) à envoyer avec le statut. */
  relayPointId?: string
  /** Action de repli (échec), affichée en second et sans mise en avant. */
  secondary?: boolean
}

export interface DriverStepContext {
  /** Relais choisi par l'expéditeur comme destination (annonce). Sans lui, aucun dépôt n'est proposé. */
  destinationRelayPointId?: string
}

/** Actions possibles pour le livreur, la principale d'abord ; liste vide = rien à faire (attente, incident, fini). */
export function driverSteps(status: string, ctx: DriverStepContext = {}): DriverStep[] {
  const t = translate
  const failed: DriverStep = {
    to: 'DELIVERY_ATTEMPT_FAILED',
    label: t('services.deliverylifecycle.step_attempt_failed'),
    needsReason: true,
    secondary: true,
  }
  const deliver: DriverStep = {
    to: 'DELIVERED',
    label: t('services.deliverylifecycle.colis_remis'),
    needsCode: true,
    codeKind: 'DELIVERY',
    codeFrom: t('services.deliverylifecycle.le_destinataire'),
  }
  switch (canonicalStatus(status)) {
    case 'ASSIGNED':
      return [{ to: 'PICKED_UP', label: t('services.deliverylifecycle.j_ai_recupere_le_colis'), needsCode: true, codeKind: 'PICKUP', codeFrom: t('services.deliverylifecycle.l_expediteur') }]
    case 'PICKED_UP':
      return [{ to: 'IN_TRANSIT', label: t('services.deliverylifecycle.je_suis_en_route') }]
    case 'IN_TRANSIT': {
      const steps: DriverStep[] = [deliver]
      if (ctx.destinationRelayPointId) {
        steps.push({ to: 'AT_RELAY_HUB', label: t('services.deliverylifecycle.step_deposit_relay'), needsCode: true, codeKind: 'DEPOSIT', codeFrom: t('parcel.handover.from_counter'), relayPointId: ctx.destinationRelayPointId })
      }
      return [...steps, failed]
    }
    case 'AT_RELAY_HUB':
      return [
        { to: 'OUT_FOR_DELIVERY', label: t('services.deliverylifecycle.step_final_leg') },
        { to: 'IN_TRANSIT', label: t('services.deliverylifecycle.step_resume_transit'), needsCode: true, codeKind: 'EXIT', codeFrom: t('parcel.handover.from_counter'), secondary: true },
      ]
    case 'OUT_FOR_DELIVERY':
      return [deliver, failed]
    case 'DELIVERY_ATTEMPT_FAILED':
      return [{ to: 'OUT_FOR_DELIVERY', label: t('services.deliverylifecycle.step_retry') }]
    default:
      return []
  }
}

/** Action principale (compatibilité) : la première de `driverSteps`, `null` s'il n'y en a pas. */
export function nextDriverStep(status: string, ctx: DriverStepContext = {}): DriverStep | null {
  return driverSteps(status, ctx)[0] ?? null
}

export function normalizeCoreDelivery(d: any): CoreDelivery {
  const name = [d?.freelancerFirstName, d?.freelancerLastName].filter(Boolean).join(' ')
  return {
    id: String(d?.id ?? ''),
    announcementId: d?.announcementId != null ? String(d.announcementId) : undefined,
    freelancerId: d?.freelancerId != null ? String(d.freelancerId) : undefined,
    status: canonicalStatus(d?.status) || 'CREATED',
    tarif: Number(d?.tarif ?? d?.amount ?? 0),
    urgency: d?.urgency,
    distanceKm: d?.distanceKm != null ? Number(d.distanceKm) : undefined,
    duration: d?.duration != null ? Number(d.duration) : undefined,
    title: d?.announcementTitle || translate('services.deliverylifecycle.livraison', { slice: String(d?.id ?? '').slice(0, 8) }),
    trackingCode: d?.trackingCode,
    freelancerName: name || undefined,
    freelancerPhone: d?.freelancerPhone,
    createdAt: d?.createdAt,
    updatedAt: d?.updatedAt,
  }
}

export async function getDelivery(id: string): Promise<CoreDelivery> {
  const res = await apiClient.get(`/api/v1/deliveries/${id}`)
  return normalizeCoreDelivery(res.data)
}

export async function listDriverDeliveries(freelancerId: string): Promise<CoreDelivery[]> {
  if (!freelancerId) return []
  const res = await apiClient.get(`/api/v1/deliveries/freelancer/${freelancerId}`)
  return (Array.isArray(res.data) ? res.data : []).map(normalizeCoreDelivery)
}

/** Livraisons du livreur avec leur annonce (en parallèle, une requête par annonce distincte). */
export async function loadDriverDeliveries(freelancerId: string): Promise<DriverDelivery[]> {
  const deliveries = await listDriverDeliveries(freelancerId)
  const ids = Array.from(new Set(deliveries.map((d) => d.announcementId).filter(Boolean))) as string[]
  const byId = new Map<string, AnnouncementResponseDTO>()
  await Promise.all(
    ids.map(async (id) => {
      try {
        byId.set(id, await getAnnouncementById(id))
      } catch {
        /* annonce illisible : la livraison reste affichée sans adresses */
      }
    }),
  )
  return deliveries.map((delivery) => ({
    delivery,
    announcement: delivery.announcementId ? byId.get(delivery.announcementId) : undefined,
  }))
}

export interface StatusUpdateOptions {
  /** Code remis par le destinataire (obligatoire pour DELIVERED quand le Core l'exige). */
  confirmationCode?: string
  relayPointId?: string
  clientId?: string
  /** Motif d'un échec (FAILED) ou d'une annulation (CANCELLED), conservé dans le Core. */
  reason?: string
}

/** Fait avancer la livraison. Les refus du Core (code invalide, transition interdite) sont remontés tels quels. */
export async function setDeliveryStatus(
  deliveryId: string,
  status: DeliveryStatus,
  opts: StatusUpdateOptions = {},
): Promise<CoreDelivery> {
  const res = await apiClient.patch(`/api/v1/deliveries/${deliveryId}/status`, {
    status,
    confirmationCode: opts.confirmationCode || undefined,
    relayPointId: opts.relayPointId || undefined,
    clientId: opts.clientId || undefined,
    reason: opts.reason || undefined,
  })
  return normalizeCoreDelivery(res.data)
}

/** Annule une livraison (livreur assigné ou expéditeur). Le Core refuse l'annulation d'un colis déjà en route (409). */
export async function cancelDelivery(deliveryId: string, reason?: string): Promise<CoreDelivery> {
  const res = await apiClient.patch(`/api/v1/deliveries/${deliveryId}/cancel`, undefined, {
    params: reason ? { reason } : undefined,
  })
  return normalizeCoreDelivery(res.data)
}

/** Message lisible depuis une erreur axios du Core (ProblemDetail, ApiResponse ou texte). */
export function coreErrorMessage(e: any, fallback = translate('services.deliverylifecycle.le_core_a_refuse_la')): string {
  // Refus typé du Core (relais fermé ou plein, preuve exigée, caisse, trop de demandes…) : texte dans la langue active.
  const typed = coreErrorText(e)
  if (typed) return typed
  const d = e?.response?.data
  return d?.detail || d?.error?.message || d?.message || (typeof d === 'string' ? d : '') || e?.message || fallback
}
