// @vitest-environment jsdom
import { StrictMode } from 'react'
import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/context/I18nContext', () => ({ useT: () => (k: string) => k }))
const startSelection = vi.fn()
vi.mock('@/services/selectionPaymentService', async (orig) => ({
  ...(await orig<object>()),
  startSelection: (...a: unknown[]) => startSelection(...a),
  confirmSelection: vi.fn(),
}))

import { SelectionPaymentDialog } from '@/components/payment/SelectionPaymentDialog'

beforeEach(() => { startSelection.mockReset().mockRejectedValue({ response: { status: 503, data: { detail: 'no escrow' } } }) })
afterEach(cleanup)

describe('SelectionPaymentDialog', () => {
  it('creates one payment intent, even when the effect runs twice (development double invocation)', async () => {
    render(<StrictMode><SelectionPaymentDialog open onOpenChange={() => {}} announcementId="a" responseId="r" courierName="X" onDone={() => {}} /></StrictMode>)
    await waitFor(() => expect(screen.queryByText(/start_error/)).toBeTruthy())
    expect(startSelection).toHaveBeenCalledTimes(1)
  })

  it('"Recommencer" tries again after a failure', async () => {
    render(<SelectionPaymentDialog open onOpenChange={() => {}} announcementId="a" responseId="r" courierName="X" onDone={() => {}} />)
    await waitFor(() => expect(screen.queryByText(/start_error/)).toBeTruthy())
    fireEvent.click(screen.getByText('payment.selection.retry'))
    await waitFor(() => expect(startSelection).toHaveBeenCalledTimes(2))
  })
})
