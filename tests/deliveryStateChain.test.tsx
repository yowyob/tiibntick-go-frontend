// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/context/I18nContext', () => ({
  useT: () => (k: string, p?: Record<string, unknown>) => (p ? `${k}:${Object.values(p).join('|')}` : k),
}))
const history = vi.fn()
vi.mock('@/services/deliveryService', async (orig) => ({ ...(await orig<typeof import('@/services/deliveryService')>()), getDeliveryHistory: (...a: unknown[]) => history(...a) }))
import { normalizeStatus } from '@/services/deliveryService'
import { DELIVERY_STATUSES } from '@/lib/deliveryStatus'

import { DeliveryStateChain, blockRef } from '@/components/delivery/DeliveryStateChain'

const labelOf = (s: string) => `L:${s}`
const step = (id: string, status: string, extra: Record<string, unknown> = {}) => ({ id, status, at: '2027-01-01T08:00:00Z', ...extra })

beforeEach(() => {
  history.mockReset()
  ;(globalThis as any).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
  ;(globalThis as any).IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} }
  Element.prototype.scrollIntoView ??= () => {}
})
afterEach(cleanup)

describe('the chain of states of a delivery', () => {
  it('shows one card per state, oldest first, linked like a chain', async () => {
    history.mockResolvedValue([step('aaaaaa11-0000', 'PENDING'), step('bbbbbb22-0000', 'ASSIGNED', { courierId: 'c1' }), step('cccccc33-0000', 'DELIVERED')])
    render(<DeliveryStateChain announcementId="ann-1" labelOf={labelOf} />)
    const cards = await screen.findAllByRole('button')
    expect(cards).toHaveLength(3)
    expect(cards[0].textContent).toContain('L:PENDING')
    expect(cards[0].textContent).toContain('#1')
    expect(cards[0].textContent).toContain('aaaaaa')
    expect(cards[2].textContent).toContain('L:DELIVERED')
    expect(history).toHaveBeenCalledWith('ann-1')
  })

  it('a card opens what was true at that state: the courier, the attempt, the reason, the price, the proof', async () => {
    history.mockResolvedValue([
      step('aaaaaa11-0000', 'PENDING'),
      step('cccccc33-0000', 'DELIVERED', {
        from: 'IN_TRANSIT', courierId: 'c1', attempts: 2, reason: 'Porte fermée', amount: 2500, currency: 'XAF', late: true,
        proof: { photoUrl: '/p.jpg', signatureUrl: '/s.png', latitude: 3.86, longitude: 11.52 },
      }),
    ])
    render(<DeliveryStateChain announcementId="ann-1" labelOf={labelOf} courier={{ id: 'c1', name: 'Awa Ndiaye' }} trackingCode="TNT-1" />)
    fireEvent.click((await screen.findAllByRole('button'))[1])
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    const dialog = screen.getByRole('dialog').textContent ?? ''
    expect(dialog).toContain('L:DELIVERED')
    expect(dialog).toContain('L:IN_TRANSIT')
    expect(dialog).toContain('Awa Ndiaye')
    expect(dialog).toContain('Porte fermée')
    expect(dialog).toContain('2500 XAF')
    expect(dialog).toContain('3.86000, 11.52000')
    expect(screen.getAllByRole('img').map((i) => i.getAttribute('src'))).toEqual(['/p.jpg', '/s.png'])
    expect(screen.getByRole('link').getAttribute('href')).toContain('track=TNT-1')
  })

  it('no journal for this delivery (older than the journal, or no delivery yet): a sentence, not an error', async () => {
    history.mockResolvedValue([])
    render(<DeliveryStateChain announcementId="ann-1" labelOf={labelOf} />)
    expect(await screen.findByText('ui.chain.empty')).toBeTruthy()
  })

  it('a failed read says so and can be retried', async () => {
    history.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce([step('aaaaaa11-0000', 'PENDING')])
    render(<DeliveryStateChain announcementId="ann-1" labelOf={labelOf} />)
    const retry = await screen.findByRole('button')
    fireEvent.click(retry)
    await waitFor(() => expect(screen.getAllByRole('button')[0].textContent).toContain('L:PENDING'))
  })

  it('a block reference is the first six characters of the id', () => {
    expect(blockRef('aaaaaa11-0000-4000')).toBe('aaaaaa')
  })
})

describe('the states of the chain are the states of a delivery in the Core', () => {
  it('every state the Core journals is understood as itself (CREATED is shown as « en attente », PENDING)', () => {
    for (const status of DELIVERY_STATUSES) {
      expect(normalizeStatus(status), status).toBe(status === 'CREATED' ? 'PENDING' : status)
    }
  })
})
