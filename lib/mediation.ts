import { translate, lazyValue } from '@/lib/i18n/global'
/**
 * Règles du poste de travail du médiateur. Reflète la machine à états de `Dispute` côté Core :
 *   OPEN → (assigner) → UNDER_INVESTIGATION → (démarrer) → MEDIATION_IN_PROGRESS → (trancher) → CLOSED_RESOLVED
 *   ou PENDING_COMPENSATION → (paiement confirmé) → COMPENSATED ; escalade possible vers PENDING_ARBITRATION.
 */

export type MediationAction =
  | 'assign-self'
  | 'start'
  | 'rule'
  | 'escalate'
  | 'close'
  | 'confirm-compensation'
  | 'comment'

export const DISPUTE_STATUS_LABELS: Record<string, string> = lazyValue(() => ({
  OPEN: 'Ouvert',
  UNDER_INVESTIGATION: 'En instruction',
  AWAITING_EVIDENCE: translate('lib.mediation.preuves_demandees'),
  MEDIATION_IN_PROGRESS: translate('lib.mediation.mediation_en_cours'),
  PENDING_ARBITRATION: 'En arbitrage',
  PENDING_COMPENSATION: translate('lib.mediation.indemnisation_a_regler'),
  COMPENSATED: translate('lib.mediation.indemnise'),
  CLOSED_RESOLVED: translate('lib.mediation.clos_resolu'),
  CLOSED_WITHDRAWN: translate('lib.mediation.clos_retire'),
  CLOSED_EXPIRED: translate('lib.mediation.clos_expire'),
}))

const TERMINAL = new Set(['COMPENSATED', 'CLOSED_RESOLVED', 'CLOSED_WITHDRAWN', 'CLOSED_EXPIRED'])

export function isTerminalDispute(status: string): boolean {
  return TERMINAL.has(status)
}

export function disputeStatusLabel(status: string): string {
  return DISPUTE_STATUS_LABELS[status] ?? status
}

export interface MediationContext {
  status: string
  assignedMediatorId?: string | null
  /** Acteur connecté (le médiateur). */
  actorId?: string | null
}

/** Actions proposées au médiateur pour un litige donné — le Core reste l'autorité (409 sinon). */
export function availableActions(d: MediationContext): MediationAction[] {
  if (isTerminalDispute(d.status)) return []
  const actions: MediationAction[] = ['comment']
  const mine = !!d.actorId && d.assignedMediatorId === d.actorId
  switch (d.status) {
    case 'OPEN':
      actions.unshift('assign-self')
      actions.push('close')
      break
    case 'UNDER_INVESTIGATION':
      if (mine) actions.unshift('start')
      actions.push('escalate', 'close')
      break
    case 'AWAITING_EVIDENCE':
      actions.push('close')
      break
    case 'MEDIATION_IN_PROGRESS':
      if (mine) actions.unshift('rule')
      actions.push('escalate', 'close')
      break
    case 'PENDING_ARBITRATION':
      actions.unshift('rule')
      actions.push('close')
      break
    case 'PENDING_COMPENSATION':
      actions.unshift('confirm-compensation')
      break
  }
  return actions
}

export interface QueueDispute {
  id: string
  status: string
  priority?: string
  assignedMediatorId?: string | null
  filedAt?: string
  deadline?: string
}

export interface MediatorQueues {
  /** Litiges non pris en charge. */
  unassigned: QueueDispute[]
  /** Litiges dont je suis le médiateur, encore actifs. */
  mine: QueueDispute[]
  /** Litiges actifs pris par un collègue. */
  others: QueueDispute[]
  /** Terminés. */
  closed: QueueDispute[]
}

const PRIORITY_RANK: Record<string, number> = { CRITICAL: 0, HIGH: 1, NORMAL: 2, LOW: 3 }

function urgency(a: QueueDispute, b: QueueDispute): number {
  const pa = PRIORITY_RANK[a.priority ?? 'NORMAL'] ?? 2
  const pb = PRIORITY_RANK[b.priority ?? 'NORMAL'] ?? 2
  if (pa !== pb) return pa - pb
  // à priorité égale : l'échéance la plus proche d'abord, sans échéance en dernier
  const da = a.deadline ? Date.parse(a.deadline) : Number.POSITIVE_INFINITY
  const db = b.deadline ? Date.parse(b.deadline) : Number.POSITIVE_INFINITY
  if (da !== db) return da - db
  return (Date.parse(a.filedAt ?? '') || 0) - (Date.parse(b.filedAt ?? '') || 0)
}

/** Répartit les litiges du tenant en files de travail, les plus urgents en premier. */
export function buildQueues<T extends QueueDispute>(
  disputes: T[],
  actorId?: string | null,
): { unassigned: T[]; mine: T[]; others: T[]; closed: T[] } {
  const out = { unassigned: [] as T[], mine: [] as T[], others: [] as T[], closed: [] as T[] }
  for (const d of disputes) {
    if (isTerminalDispute(d.status)) out.closed.push(d)
    else if (!d.assignedMediatorId) out.unassigned.push(d)
    else if (actorId && d.assignedMediatorId === actorId) out.mine.push(d)
    else out.others.push(d)
  }
  out.unassigned.sort(urgency)
  out.mine.sort(urgency)
  out.others.sort(urgency)
  out.closed.sort((a, b) => (Date.parse(b.filedAt ?? '') || 0) - (Date.parse(a.filedAt ?? '') || 0))
  return out
}

export const RESOLUTION_OPTIONS = lazyValue(() => {
  return (
([
  { value: 'COMPENSATION_GRANTED', label: translate('lib.mediation.indemnisation_accordee'), compensation: true },
  { value: 'PARTIAL_COMPENSATION', label: translate('lib.mediation.indemnisation_partielle'), compensation: true },
  { value: 'COMPLAINT_DISMISSED', label: translate('lib.mediation.plainte_rejetee'), compensation: false },
  { value: 'MUTUAL_AGREEMENT', label: translate('lib.mediation.accord_amiable'), compensation: false },
  { value: 'REDELIVERY_ORDERED', label: translate('lib.mediation.nouvelle_livraison_ordonnee'), compensation: false },
] as const)
  )
})

export const CLOSURE_OPTIONS = lazyValue(() => ([
  { value: 'RESOLVED_WITHOUT_COMPENSATION', label: translate('lib.mediation.resolu_sans_indemnisation') },
  { value: 'EXPIRED', label: translate('lib.mediation.expire_sans_reponse') },
] as const))

export interface RulingForm {
  resolutionType: string
  summary: string
  amount?: string
  currency?: string
  beneficiaryId?: string
}

/** Valide la décision avant envoi ; retourne un message d'erreur ou null. */
export function validateRuling(form: RulingForm): string | null {
  const option = RESOLUTION_OPTIONS.find((o) => o.value === form.resolutionType)
  if (!option) return translate('lib.mediation.choisissez_le_type_de_decision')
  if (form.summary.trim().length < 10) return translate('lib.mediation.motivez_la_decision_10_caracteres')
  if (option.compensation) {
    const amount = Number((form.amount ?? '').replace(',', '.'))
    if (!Number.isFinite(amount) || amount <= 0) return translate('lib.mediation.indiquez_le_montant_de_l')
    if (!form.beneficiaryId?.trim()) return translate('lib.mediation.indiquez_le_beneficiaire_de_l')
  }
  return null
}

/** Commentaires visibles dans un fil : un non-médiateur ne voit jamais les notes internes. */
export function visibleComments<T extends { internal: boolean }>(comments: T[] | undefined, asMediator: boolean): T[] {
  return (comments ?? []).filter((c) => asMediator || !c.internal)
}

const INCIDENT_FINISHED = new Set(['RESOLVED', 'CLOSED', 'CANCELLED'])

/** Actions de gestion proposées pour un incident (le Core refuse les transitions interdites). */
export function incidentManageActions(status: string): Array<'resolve' | 'close'> {
  if (status === 'RESOLVED') return ['close']
  if (INCIDENT_FINISHED.has(status)) return []
  return ['resolve']
}
