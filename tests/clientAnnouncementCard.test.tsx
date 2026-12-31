// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/context/I18nContext', () => ({ useT: () => (k: string) => k }))
vi.mock('@/components/client/HandoverCodesCard', () => ({ HandoverCodesCard: () => null }))
vi.mock('@/components/destination/NeedDestinationManager', () => ({ NeedDestinationButton: () => null }))

import { ClientAnnouncementCard } from '@/components/client/ClientAnnouncementCard'

afterEach(cleanup)
const card = (status: string) => render(<ClientAnnouncementCard a={{ id: 'a1', title: 'T', status, pricingMode: 'FIXED_PRICE' } as never} index={0} userId="u" onDetails={() => {}} onDelete={() => {}} onPublish={() => {}} />)

describe('« Retirer » only while the announcement can still be withdrawn', () => {
  it.each(['PUBLISHED', 'IN_NEGOTIATION', 'DRAFT'])('shown when %s', (s) => { card(s); expect(screen.queryByText('user.retirer')).toBeTruthy() })
  it.each(['ASSIGNED', 'CANCELLED', 'COMPLETED'])('hidden when %s', (s) => { card(s); expect(screen.queryByText('user.retirer')).toBeNull() })
})

describe('« Publier » only for a draft', () => {
  it('shown for DRAFT', () => { card('DRAFT'); expect(screen.queryByText('user.publier')).toBeTruthy() })
  it.each(['PUBLISHED', 'IN_NEGOTIATION', 'ASSIGNED', 'CANCELLED', 'COMPLETED'])('hidden when %s (the Core only re-reads an announcement on publish)', (s) => { card(s); expect(screen.queryByText('user.publier')).toBeNull() })
})
