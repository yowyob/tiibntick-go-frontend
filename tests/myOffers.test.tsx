// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/context/I18nContext', () => ({ useT: () => (k: string, v?: Record<string, unknown>) => (v ? `${k}:${JSON.stringify(v)}` : k) }))
vi.mock('@/components/chat/NegotiationChat', () => ({ default: (p: { announcementId: string }) => <div data-testid="chat">{p.announcementId}</div> }))

import { MyOffers } from '@/components/freelancer/MyOffers'

afterEach(cleanup)
const base = { loading: false, error: null, onRetry: () => {}, myIds: ['c1'], user: { id: 'u1' }, onGoToListings: () => {}, onGoToDeliveries: () => {} }
const a = (id: string, o: object) => ({ id, title: id, pricingMode: 'QUOTE', pickupAddress: {}, deliveryAddress: {}, ...o }) as never

describe('MyOffers', () => {
  it('says so when the courier answered nothing', () => {
    render(<MyOffers {...base} announcements={[]} />)
    expect(screen.getByText('offers.empty_title')).toBeTruthy()
  })
  it('lists a waiting offer first, with its price and the chat, and an accepted one with the deliveries shortcut', () => {
    render(<MyOffers {...base} announcements={[
      a('accepted', { status: 'ASSIGNED', assignedDeliveryPersonId: 'c1', myResponse: { status: 'ACCEPTED', proposedPrice: 3000 } }),
      a('waiting', { status: 'IN_NEGOTIATION', myResponse: { status: 'SENT', proposedPrice: 2500 } }),
    ]} />)
    const cards = document.querySelectorAll('[data-offer-state]')
    expect([...cards].map((c) => c.getAttribute('data-offer-state'))).toEqual(['waiting', 'accepted'])
    expect(screen.getByText('offers.state.waiting')).toBeTruthy()
    expect(screen.getAllByTestId('chat')).toHaveLength(1)
    expect(screen.getByText('offers.go_deliveries')).toBeTruthy()
    expect(screen.getByText(/2 500/)).toBeTruthy()
  })
  it('offers the listings again when another courier was chosen', () => {
    render(<MyOffers {...base} announcements={[a('lost', { status: 'ASSIGNED', assignedDeliveryPersonId: 'other' })]} />)
    expect(screen.getByText('offers.state.lost')).toBeTruthy()
    expect(screen.getByText('offers.go_listings')).toBeTruthy()
  })
})
