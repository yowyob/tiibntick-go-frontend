// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import fs from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CodeBubble } from '@/components/parcel/CodeBubble'
import { I18nProvider } from '@/context/I18nContext'
import { REVEAL_MS } from '@/lib/parcelCodes'
import fr from '@/locales/fr.json'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const reveal = vi.hoisted(() => vi.fn())
vi.mock('@/services/parcelCodeService', () => ({ revealParcelCode: reveal }))

const ui = (props: Parameters<typeof CodeBubble>[0]) =>
  createElement(I18nProvider, { initialLanguage: 'fr', initialBundle: fr as any } as any, createElement(CodeBubble, props))

const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve() }) }

beforeEach(() => { vi.useFakeTimers(); reveal.mockReset() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('bulle d’un code de remise', () => {
  it('au départ le code n’est nulle part dans la page : seulement « Code reçu » et le bouton', () => {
    const { container } = render(ui({ messageId: 'm1', mine: false }))
    expect(screen.getByText('Code reçu')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Afficher le code' })).toBeTruthy()
    expect(container.textContent).not.toMatch(/\d{6}/)
    expect(reveal).not.toHaveBeenCalled()
  })

  it('côté expéditeur la bulle dit « Code envoyé »', () => {
    render(ui({ messageId: 'm1', mine: true }))
    expect(screen.getByText('Code envoyé')).toBeTruthy()
  })

  it('« Afficher le code » lit le code, le nomme (code de dépôt) et le rend copiable', async () => {
    reveal.mockResolvedValue({ messageId: 'm1', deliveryId: 'D1', kind: 'DEPOSIT', state: 'OPEN', code: '482915' })
    const { container } = render(ui({ messageId: 'm1', mine: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await flush()
    expect(reveal).toHaveBeenCalledWith('m1')
    expect(container.textContent).toContain('482915')
    expect(screen.getAllByText('Code de dépôt').length).toBeGreaterThan(0)
    expect(container.querySelector('[data-copy-state]')).toBeTruthy()
  })

  it(`se re-masque seul au bout de ${REVEAL_MS / 1000} s`, async () => {
    reveal.mockResolvedValue({ messageId: 'm1', deliveryId: 'D1', kind: 'PICKUP', state: 'OPEN', code: '123456' })
    const { container } = render(ui({ messageId: 'm1', mine: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await flush()
    expect(container.textContent).toContain('123456')
    await act(async () => { vi.advanceTimersByTime(REVEAL_MS - 1) })
    expect(container.textContent).toContain('123456')
    await act(async () => { vi.advanceTimersByTime(2) })
    expect(container.textContent).not.toContain('123456')
    expect(screen.getByRole('button', { name: 'Afficher le code' })).toBeTruthy()
  })

  it('se re-masque quand on quitte l’onglet', async () => {
    reveal.mockResolvedValue({ messageId: 'm1', deliveryId: 'D1', kind: 'EXIT', state: 'OPEN', code: '777888' })
    const { container } = render(ui({ messageId: 'm1', mine: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await flush()
    expect(container.textContent).toContain('777888')
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(container.textContent).not.toContain('777888')
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
  })

  it('« Masquer » masque tout de suite', async () => {
    reveal.mockResolvedValue({ messageId: 'm1', deliveryId: 'D1', kind: 'PICKUP', state: 'OPEN', code: '135790' })
    const { container } = render(ui({ messageId: 'm1', mine: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await flush()
    fireEvent.click(screen.getByRole('button', { name: 'Masquer' }))
    expect(container.textContent).not.toContain('135790')
  })

  it('étape terminée : « Étape terminée, code masqué », aucun code, plus de bouton', async () => {
    reveal.mockResolvedValue({ messageId: 'm1', deliveryId: 'D1', kind: 'DEPOSIT', state: 'DONE', code: null })
    const { container } = render(ui({ messageId: 'm1', mine: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await flush()
    expect(screen.getByText('Étape terminée, code masqué')).toBeTruthy()
    expect(container.textContent).not.toMatch(/\d{6}/)
    expect(screen.queryByRole('button', { name: 'Afficher le code' })).toBeNull()
  })

  it('un refus du Core est dit, sans « Réessayer » quand il est définitif, avec quand c’est une panne', async () => {
    reveal.mockRejectedValueOnce(Object.assign(new Error('x'), { response: { status: 403, data: { code: 'CODE_NOT_YOURS' } } }))
    const { unmount } = render(ui({ messageId: 'm1', mine: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await flush()
    expect(screen.getByRole('alert').textContent).toContain('Vous n’avez pas le droit')
    expect(screen.queryByRole('button', { name: /Réessayer|Afficher le code/ })).toBeNull()
    unmount()

    reveal.mockRejectedValueOnce(new Error('Network Error'))
    reveal.mockResolvedValueOnce({ messageId: 'm1', deliveryId: 'D1', kind: 'PICKUP', state: 'OPEN', code: '246810' })
    const { container } = render(ui({ messageId: 'm1', mine: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await flush()
    expect(screen.getByRole('alert').textContent).toContain('injoignable')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await flush()
    expect(container.textContent).toContain('246810')
  })

  it('le bouton est occupé pendant la lecture (pas de double lecture)', async () => {
    let resolve!: (v: unknown) => void
    reveal.mockReturnValue(new Promise((r) => { resolve = r }))
    render(ui({ messageId: 'm1', mine: false }))
    const button = screen.getByRole('button', { name: 'Afficher le code' }) as HTMLButtonElement
    fireEvent.click(button)
    await flush()
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(button)
    expect(reveal).toHaveBeenCalledTimes(1)
    await act(async () => { resolve({ messageId: 'm1', deliveryId: 'D1', kind: 'PICKUP', state: 'DONE', code: null }) })
  })

  it('le destinataire peut transférer le code de livraison reçu, pas un autre code', async () => {
    const onForward = vi.fn()
    reveal.mockResolvedValue({ messageId: 'm1', deliveryId: 'D1', kind: 'DELIVERY', state: 'OPEN', code: '112233' })
    render(ui({ messageId: 'm1', mine: false, onForward }))
    expect(screen.queryByRole('button', { name: 'Transférer' })).toBeNull() // kind inconnu tant que non lu
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await flush()
    fireEvent.click(screen.getByRole('button', { name: 'Transférer' }))
    expect(onForward).toHaveBeenCalledWith('m1')
  })

  it('un code de retrait n’offre pas de transfert', async () => {
    reveal.mockResolvedValue({ messageId: 'm1', deliveryId: 'D1', kind: 'PICKUP', state: 'OPEN', code: '445566' })
    render(ui({ messageId: 'm1', mine: false, onForward: vi.fn() }))
    fireEvent.click(screen.getByRole('button', { name: 'Afficher le code' }))
    await flush()
    expect(screen.queryByRole('button', { name: 'Transférer' })).toBeNull()
  })

  it('aucun stockage du navigateur n’est utilisé par la bulle, le service ni l’aperçu des messages', () => {
    const root = path.join(__dirname, '..')
    for (const f of ['components/parcel/CodeBubble.tsx', 'services/parcelCodeService.ts', 'lib/parcelCodes.ts', 'components/parcel/useParcelChat.ts']) {
      const src = fs.readFileSync(path.join(root, f), 'utf8')
      expect(src, f).not.toMatch(/localStorage\.setItem|sessionStorage|indexedDB|document\.cookie/)
    }
  })
})
