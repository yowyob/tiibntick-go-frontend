import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { OfflineBanner } from '@/components/freelancer/OfflineBanner'
import { proofKindLabel } from '@/components/freelancer/DeliveryProofsGallery'
import { I18nProvider } from '@/context/I18nContext'
import fr from '@/locales/fr.json'

const base = { online: true, pending: 0, stuck: 0, flushing: false, locked: false, expiring: null as null | { count: number; hours: number; hoursLeft: number }, flushNow: async () => undefined, discardStuck: async () => {} }
const html = (over: Partial<typeof base>) => renderToStaticMarkup(
    createElement(I18nProvider, { initialLanguage: 'fr', initialBundle: fr as any } as any, createElement(OfflineBanner, { state: { ...base, ...over } as any })),
  )

describe('OfflineBanner', () => {
  it('invisible quand tout va bien', () => {
    expect(html({})).toBe('')
  })
  it('annonce le mode hors-ligne et les actions gardées', () => {
    const h = html({ online: false })
    expect(h).toContain('data-testid="offline-banner"')
    expect(h).toContain('hors-ligne')
    expect(h).toContain('gardées sur le téléphone')
  })
  it("compte les actions en attente et propose l'envoi manuel au retour du réseau", () => {
    const h = html({ pending: 2 })
    expect(h).toContain("2 actions en attente d&#x27;envoi")
    expect(h).toContain('Envoyer maintenant')
  })
  it("quand des preuves attendent le code d'appareil, le dit et propose de le saisir", () => {
    const h = html({ pending: 1, locked: true })
    expect(h).toContain('attendent votre code')
    expect(h).toContain('Saisir le code')
    expect(h).not.toContain('Envoyer maintenant')
  })
  it('prévient des preuves qui vont être supprimées', () => {
    const h = html({ pending: 1, expiring: { count: 2, hours: 0, hoursLeft: 5 } })
    expect(h).toContain('2 preuve(s) seront supprimées dans 5 h')
  })
  it('signale les actions bloquées et propose de les abandonner', () => {
    const h = html({ pending: 3, stuck: 1 })
    expect(h).toContain('1 action(s) refusée(s)')
    expect(h).toContain('Abandonner')
    expect(h).toContain("2 actions en attente")
  })
})

describe('DeliveryProofsGallery', () => {
  it('libellés de preuve', () => {
    expect(proofKindLabel('SIGNATURE')).toBe('Signature')
    expect(proofKindLabel('PICKUP_PHOTO')).toBe('Photo au retrait')
    expect(proofKindLabel('INCONNU')).toBe('INCONNU')
  })
})

describe('OfflineBanner in English', () => {
  it('renders the English catalog when the reader language is English', async () => {
    const en = (await import('@/locales/en.json')).default
    const h = renderToStaticMarkup(
      createElement(I18nProvider, { initialLanguage: 'en', initialBundle: en as any } as any,
        createElement(OfflineBanner, { state: { ...base, pending: 3, stuck: 1 } as any })),
    )
    expect(h).toContain('Abandon')
    expect(h).toContain('1 action(s) rejected by the Core.')
    expect(h).not.toContain('Abandonner')
  })
})
