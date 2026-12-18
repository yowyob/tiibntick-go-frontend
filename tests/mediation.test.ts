import { describe, expect, it } from 'vitest'
import {
  availableActions,
  buildQueues,
  incidentManageActions,
  validateRuling,
  visibleComments,
} from '@/lib/mediation'
import { homePathFor, isStaffUserType, mapAuthoritiesToUserType } from '@/lib/auth-mapper'

const ME = 'actor-me'

describe('actions du médiateur selon l’état du litige', () => {
  it('un litige ouvert se prend en charge, sans pouvoir être tranché', () => {
    const a = availableActions({ status: 'OPEN', assignedMediatorId: null, actorId: ME })
    expect(a).toContain('assign-self')
    expect(a).not.toContain('rule')
    expect(a).not.toContain('start')
  })

  it('seul le médiateur assigné démarre la médiation puis tranche', () => {
    expect(availableActions({ status: 'UNDER_INVESTIGATION', assignedMediatorId: ME, actorId: ME })).toContain('start')
    expect(availableActions({ status: 'UNDER_INVESTIGATION', assignedMediatorId: 'other', actorId: ME })).not.toContain('start')
    expect(availableActions({ status: 'MEDIATION_IN_PROGRESS', assignedMediatorId: ME, actorId: ME })).toContain('rule')
    expect(availableActions({ status: 'MEDIATION_IN_PROGRESS', assignedMediatorId: 'other', actorId: ME })).not.toContain('rule')
  })

  it('l’arbitrage peut être tranché par tout médiateur', () => {
    expect(availableActions({ status: 'PENDING_ARBITRATION', assignedMediatorId: 'other', actorId: ME })).toContain('rule')
  })

  it('une indemnisation à régler attend la confirmation du paiement', () => {
    expect(availableActions({ status: 'PENDING_COMPENSATION', assignedMediatorId: ME, actorId: ME })).toEqual([
      'confirm-compensation',
      'comment',
    ])
  })

  it('un litige terminé n’offre aucune action', () => {
    for (const status of ['COMPENSATED', 'CLOSED_RESOLVED', 'CLOSED_WITHDRAWN', 'CLOSED_EXPIRED']) {
      expect(availableActions({ status, assignedMediatorId: ME, actorId: ME })).toEqual([])
    }
  })
})

describe('files de travail', () => {
  const d = (id: string, status: string, over: Record<string, unknown> = {}) => ({ id, status, ...over })

  it('répartit à prendre / les miens / collègues / clos', () => {
    const q = buildQueues(
      [
        d('a', 'OPEN'),
        d('b', 'UNDER_INVESTIGATION', { assignedMediatorId: ME }),
        d('c', 'MEDIATION_IN_PROGRESS', { assignedMediatorId: 'other' }),
        d('e', 'CLOSED_RESOLVED', { assignedMediatorId: ME }),
      ],
      ME,
    )
    expect(q.unassigned.map((x) => x.id)).toEqual(['a'])
    expect(q.mine.map((x) => x.id)).toEqual(['b'])
    expect(q.others.map((x) => x.id)).toEqual(['c'])
    expect(q.closed.map((x) => x.id)).toEqual(['e'])
  })

  it('trie par priorité puis par échéance la plus proche', () => {
    const q = buildQueues(
      [
        d('low', 'OPEN', { priority: 'LOW' }),
        d('late-high', 'OPEN', { priority: 'HIGH', deadline: '2030-01-10T00:00:00Z' }),
        d('soon-high', 'OPEN', { priority: 'HIGH', deadline: '2030-01-02T00:00:00Z' }),
        d('crit', 'OPEN', { priority: 'CRITICAL' }),
        d('no-deadline-high', 'OPEN', { priority: 'HIGH' }),
      ],
      ME,
    )
    expect(q.unassigned.map((x) => x.id)).toEqual(['crit', 'soon-high', 'late-high', 'no-deadline-high', 'low'])
  })

  it('sans identité connue, rien n’est « à moi »', () => {
    const q = buildQueues([d('b', 'UNDER_INVESTIGATION', { assignedMediatorId: ME })], null)
    expect(q.mine).toEqual([])
    expect(q.others).toHaveLength(1)
  })
})

describe('décision', () => {
  it('exige un type et une motivation', () => {
    expect(validateRuling({ resolutionType: '', summary: 'x'.repeat(20) })).toMatch(/type/i)
    expect(validateRuling({ resolutionType: 'COMPLAINT_DISMISSED', summary: 'court' })).toMatch(/Motivez/)
    expect(validateRuling({ resolutionType: 'COMPLAINT_DISMISSED', summary: 'Plainte non fondée.' })).toBeNull()
  })

  it('une indemnisation exige un montant positif et un bénéficiaire', () => {
    const base = { resolutionType: 'COMPENSATION_GRANTED', summary: 'Colis endommagé constaté.' }
    expect(validateRuling({ ...base })).toMatch(/montant/i)
    expect(validateRuling({ ...base, amount: '0', beneficiaryId: 'b' })).toMatch(/montant/i)
    expect(validateRuling({ ...base, amount: '5000' })).toMatch(/bénéficiaire/i)
    expect(validateRuling({ ...base, amount: '5 000', beneficiaryId: 'b' })).toMatch(/montant/i)
    expect(validateRuling({ ...base, amount: '5000,50', beneficiaryId: 'b' })).toBeNull()
  })
})

describe('fil de discussion', () => {
  const thread = [
    { id: '1', internal: false },
    { id: '2', internal: true },
  ]
  it('les parties ne voient jamais les notes internes', () => {
    expect(visibleComments(thread, false).map((c) => c.id)).toEqual(['1'])
    expect(visibleComments(thread, true).map((c) => c.id)).toEqual(['1', '2'])
    expect(visibleComments(undefined, false)).toEqual([])
  })
})

describe('incidents côté gestion', () => {
  it('résoudre tant que ce n’est pas fini, clore seulement après résolution', () => {
    expect(incidentManageActions('TRIAGED')).toEqual(['resolve'])
    expect(incidentManageActions('ESCALATED')).toEqual(['resolve'])
    expect(incidentManageActions('RESOLVED')).toEqual(['close'])
    expect(incidentManageActions('CLOSED')).toEqual([])
    expect(incidentManageActions('CANCELLED')).toEqual([])
  })
})

describe('compte médiateur', () => {
  it('MEDIATOR est reconnu comme rôle d’équipe et redirigé vers son espace', () => {
    expect(mapAuthoritiesToUserType(['ROLE_MEDIATOR'])).toBe('MEDIATOR')
    expect(isStaffUserType('MEDIATOR')).toBe(true)
    expect(homePathFor('MEDIATOR')).toBe('/mediator')
  })

  it('l’administrateur reste prioritaire et les autres rôles sont inchangés', () => {
    expect(mapAuthoritiesToUserType(['ROLE_MEDIATOR', 'TNT_ADMIN'])).toBe('ADMIN')
    expect(mapAuthoritiesToUserType(['ROLE_FREELANCER'])).toBe('LIVREUR')
    expect(mapAuthoritiesToUserType(['ROLE_CLIENT'])).toBe('CLIENT')
    expect(isStaffUserType('CLIENT')).toBe(false)
    expect(homePathFor('LIVREUR')).toBe('/freelancer')
    expect(homePathFor('CLIENT')).toBe('/user')
    expect(homePathFor('ADMIN')).toBe('/admin')
  })
})
