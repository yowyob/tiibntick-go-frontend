import { describe, expect, it } from 'vitest'
import { isOpenAnnouncement, offerState } from '@/lib/announcementStatus'
import type { AnnouncementResponseDTO } from '@/services/announcementService'

const ann = (o: Partial<AnnouncementResponseDTO>) => ({ id: 'a1', ...o }) as AnnouncementResponseDTO
const ME = ['courier-1', 'actor-1']

describe('isOpenAnnouncement', () => {
  it('keeps an announcement open once the first offer moved it to IN_NEGOTIATION', () => {
    expect(isOpenAnnouncement('PUBLISHED')).toBe(true)
    expect(isOpenAnnouncement('IN_NEGOTIATION')).toBe(true)
    expect(isOpenAnnouncement('ASSIGNED')).toBe(false)
    expect(isOpenAnnouncement('DRAFT')).toBe(false)
    expect(isOpenAnnouncement(undefined)).toBe(false)
  })
})

describe('offerState', () => {
  it('waits for the client while the answer is sent and the announcement open', () => {
    expect(offerState(ann({ status: 'IN_NEGOTIATION', myResponse: { status: 'SENT' } }), ME)).toBe('waiting')
    expect(offerState(ann({ status: 'PUBLISHED' }), ME)).toBe('waiting')
  })
  it('is accepted when the client chose me, by the answer or by the assignment', () => {
    expect(offerState(ann({ status: 'ASSIGNED', assignedDeliveryPersonId: 'courier-1' }), ME)).toBe('accepted')
    expect(offerState(ann({ status: 'ASSIGNED', myResponse: { status: 'ACCEPTED' } }), ME)).toBe('accepted')
  })
  it('is lost when another courier was assigned', () => {
    expect(offerState(ann({ status: 'ASSIGNED', assignedDeliveryPersonId: 'someone-else', myResponse: { status: 'REJECTED' } }), ME)).toBe('lost')
  })
  it('follows the end of the announcement', () => {
    expect(offerState(ann({ status: 'CANCELLED' }), ME)).toBe('cancelled')
    expect(offerState(ann({ status: 'COMPLETED', assignedDeliveryPersonId: 'actor-1' }), ME)).toBe('done')
    expect(offerState(ann({ status: 'COMPLETED', assignedDeliveryPersonId: 'x' }), ME)).toBe('lost')
  })
  it('reports a declined or withdrawn answer while the announcement stays open', () => {
    expect(offerState(ann({ status: 'IN_NEGOTIATION', myResponse: { status: 'REJECTED' } }), ME)).toBe('rejected')
    expect(offerState(ann({ status: 'IN_NEGOTIATION', myResponse: { status: 'CANCELLED' } }), ME)).toBe('withdrawn')
  })
})

import { flattenAddress } from '@/services/announcementService'
import { placeLabel } from '@/components/console/parts'

describe('the addresses the Core really sends', () => {
  it('does not show the placeholders the Core puts when the quarter or landmark is missing', () => {
    const a = flattenAddress({ id: null, address: { street: null, landmark: 'Unknown', quarter: 'Unknown', city: 'Douala', country: 'CM', coordinates: { latitude: 2.26, longitude: 14.07 } }, type: null })
    expect(a.street).toBe('')
    expect(a.district).toBe('')
    expect(placeLabel(a)).toBe('Douala')
    expect(a.latitude).toBe(2.26)
  })
  it('keeps a real street, quarter and landmark', () => {
    const a = flattenAddress({ address: { street: 'Rue de la Joie', quarter: 'Akwa', landmark: 'Pickup', city: 'Douala', country: 'CM' } })
    expect(a.street).toBe('Rue de la Joie')
    expect(a.district).toBe('Akwa')
    expect(a.description).toBe('')
  })
  it('says the city once when the masked view puts it in place of the street', () => {
    expect(placeLabel({ street: 'Douala', city: 'Douala' })).toBe('Douala')
    expect(placeLabel({ street: 'Akwa', city: 'Douala' })).toBe('Akwa, Douala')
  })
})

import { quoteAmountLabel } from '@/components/console/AnnouncementDetails'

describe('quoteAmountLabel', () => {
  const t = (k: string) => k
  it('follows the progress of a quote without an amount', () => {
    expect(quoteAmountLabel('PUBLISHED', t)).toBe('user.en_attente_d_offres')
    expect(quoteAmountLabel('IN_NEGOTIATION', t)).toBe('user.offres_recues')
    expect(quoteAmountLabel('ASSIGNED', t)).toBeUndefined()
    expect(quoteAmountLabel('COMPLETED', t)).toBeUndefined()
  })
})
