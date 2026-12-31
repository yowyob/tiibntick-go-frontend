// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/context/I18nContext', () => ({ useT: () => (k: string) => k }))
const toast = vi.fn()
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
const reportIncident = vi.fn()
const openDispute = vi.fn()
vi.mock('@/services/incidentService', () => ({
  INCIDENT_TYPE_OPTIONS: [{ value: 'DRIVER_GPS_LOSS', label: 'Perte GPS' }],
  declarableIncidentTypes: async () => [{ value: 'DRIVER_GPS_LOSS', label: 'Perte GPS' }],
  incidentTypeLabel: (v: string) => v,
  listMyIncidents: async () => [],
  reportIncident: (...a: unknown[]) => reportIncident(...a),
  getIncidentById: vi.fn(), getIncidentTimeline: vi.fn(), getIncidentBlockchain: vi.fn(), attachIncidentEvidence: vi.fn(),
}))
vi.mock('@/services/disputeService', () => ({
  DISPUTE_CAUSE_OPTIONS: [{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }],
  disputeCauseLabel: (v: string) => v,
  listMyDisputes: async () => ({ content: [] }),
  listDisputesByClaimant: async () => [],
  openDispute: (...a: unknown[]) => openDispute(...a),
  getDisputeById: vi.fn(), addDisputeComment: vi.fn(), addDisputeEvidence: vi.fn(), withdrawDispute: vi.fn(),
}))
vi.mock('@/services/mediaEvidenceService', () => ({ getEvidenceSignedUrl: vi.fn(), uploadEvidenceFile: vi.fn() }))

import { SupportHub } from '@/components/support/SupportHub'

beforeEach(() => { toast.mockReset(); reportIncident.mockReset().mockResolvedValue({ id: 'i1', referenceCode: 'R' }); openDispute.mockReset().mockResolvedValue({ id: 'd1', reference: 'R' }) })
afterEach(cleanup)

const missions = [{ id: 'm1', label: 'Colis Alice', platform: 'FREELANCER' as const, trackingCode: 'TNT-1', counterpartId: 'courier-1' }]

describe('support forms never ask for an identifier', () => {
  it('the incident form has no identifier field: the delivery comes from the link and the platform from the delivery', async () => {
    render(<SupportHub role="LIVREUR" actorId="a" tenantId="t" missions={missions} prefill={{ action: 'incident', missionId: 'm1', trackingCode: 'TNT-1' }} />)
    expect(document.querySelectorAll('input.font-mono')).toHaveLength(0)
    fireEvent.change(screen.getByPlaceholderText('support.supporthub.decrivez_la_situation'), { target: { value: 'Panne' } })
    fireEvent.click(screen.getByText('support.supporthub.envoyer_la_declaration'))
    await waitFor(() => expect(reportIncident).toHaveBeenCalled())
    expect(reportIncident.mock.calls[0][0]).toMatchObject({ missionId: 'm1', platform: 'FREELANCER', tenantId: 't' })
  })

  it('tells the courier there is nothing to report when no delivery is running', () => {
    render(<SupportHub role="LIVREUR" actorId="a" tenantId="t" missions={[]} prefill={{ action: 'incident' }} />)
    expect(screen.getByText('support.supporthub.aucune_livraison_a_signaler')).toBeTruthy()
  })

  it('a client disputes against the courier of the delivery, found from the delivery itself', async () => {
    render(<SupportHub role="CLIENT" actorId="c" tenantId="t" missions={missions} prefill={{ action: 'dispute', missionId: 'm1' }} />)
    expect(document.querySelectorAll('input.font-mono')).toHaveLength(0)
    fireEvent.change(document.querySelector('textarea')!, { target: { value: 'Colis abîmé' } })
    fireEvent.click(screen.getByText('support.supporthub.ouvrir_le_litige'))
    await waitFor(() => expect(openDispute).toHaveBeenCalled())
    expect(openDispute.mock.calls[0][0]).toMatchObject({ missionId: 'm1', respondentId: 'courier-1', claimantType: 'CLIENT' })
  })

  it('a second dispute on the same parcel is explained, not shown as a bare status code', async () => {
    openDispute.mockReset().mockRejectedValue({ response: { status: 409, data: { detail: 'An active dispute already exists for package: p1' } } })
    render(<SupportHub role="CLIENT" actorId="c" tenantId="t" missions={missions} prefill={{ action: 'dispute', missionId: 'm1' }} />)
    fireEvent.change(document.querySelector('textarea')!, { target: { value: 'Colis abîmé' } })
    fireEvent.click(screen.getByText('support.supporthub.ouvrir_le_litige'))
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'support.supporthub.litige_deja_ouvert', variant: 'destructive' })))
  })

  it('any other refusal shows the real cause sent by the Core', async () => {
    openDispute.mockReset().mockRejectedValue({ response: { status: 422, data: { detail: 'Description is required' } } })
    render(<SupportHub role="CLIENT" actorId="c" tenantId="t" missions={missions} prefill={{ action: 'dispute', missionId: 'm1' }} />)
    fireEvent.change(document.querySelector('textarea')!, { target: { value: 'Colis abîmé' } })
    fireEvent.click(screen.getByText('support.supporthub.ouvrir_le_litige'))
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'Description is required' })))
  })
})

import { missionsForClient, missionsForCourier } from '@/lib/supportMissions'

describe('the delivery behind an incident or a dispute', () => {
  const ann = { id: 'ann-1', deliveryId: 'del-1', title: 'Colis', pricingMode: 'QUOTE', trackingCode: 'TNT-9', assignedDeliveryPersonId: 'c1' } as never
  it('uses the delivery id, which is what the Core attaches them to, not the announcement id', () => {
    expect(missionsForCourier([ann])[0]).toMatchObject({ id: 'del-1', platform: 'FREELANCER', trackingCode: 'TNT-9' })
    expect(missionsForClient([ann])[0]).toMatchObject({ id: 'del-1', counterpartId: 'c1' })
  })
  it('a client can only dispute an announcement that has a courier', () => {
    expect(missionsForClient([{ id: 'x', title: 'Sans livreur' } as never])).toEqual([])
  })
})

import { hasDelivery } from '@/lib/supportMissions'

describe('nothing to report before a courier is chosen (D-408)', () => {
  it('an announcement has a delivery only once the courier is chosen', () => {
    expect(hasDelivery({ deliveryId: 'del-1' })).toBe(true)
    expect(hasDelivery({})).toBe(false)
    expect(hasDelivery({ deliveryId: null })).toBe(false)
  })
})
