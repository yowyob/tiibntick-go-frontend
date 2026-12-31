// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('@/context/I18nContext', () => ({
  useT: () => (key: string, params?: Record<string, unknown>) => (params ? `${key}|${Object.values(params).join(',')}` : key),
  useI18n: () => ({ language: 'fr' }),
}))
const client = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/lib/axios', () => ({ default: client }))

import { RelayDestinationPicker } from '@/components/client/RelayDestinationPicker'

afterEach(cleanup)
beforeEach(() => { client.get.mockReset() })

const relays = [
  { id: 'P1', name: 'Relais Bastos', city: 'Yaoundé', freePlaces: 3, photoUrls: ['uploads/images/point_1.jpg', 'uploads/images/point_2.png'] },
  { id: 'P2', name: 'Relais sans image', city: 'Douala', freePlaces: 3 },
]

describe("D-403 — images du point relais choisi (RelayDestinationPicker)", () => {
  it('le point choisi montre ses images, par la passerelle ; sans choix ou sans image, rien', async () => {
    client.get.mockResolvedValue({ data: relays })
    const view = (value?: string) => (
      <RelayDestinationPicker value={value} onChange={() => {}} />
    )
    const { rerender, container } = render(view())
    await waitFor(() => expect(container.querySelector('select')).toBeTruthy())
    expect(container.querySelectorAll('img')).toHaveLength(0)

    rerender(view('P1'))
    await waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(2))
    expect([...container.querySelectorAll('img')].map((i) => i.getAttribute('src')))
      .toEqual(['/api/core-gateway/uploads/images/point_1.jpg', '/api/core-gateway/uploads/images/point_2.png'])

    rerender(view('P2'))
    await waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(0))
    expect(screen.queryByRole('list')).toBeNull()
  })
})
