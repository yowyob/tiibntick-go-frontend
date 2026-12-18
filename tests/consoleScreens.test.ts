import { describe, expect, it } from 'vitest'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nProvider } from '@/context/I18nContext'
import fr from '@/locales/fr.json'
import en from '@/locales/en.json'
import { formatAmount, isQuoteAnnouncement, placeLabel, ModeTag, AnnouncementState, RouteLine, Segmented } from '@/components/console/parts'
import { ClientAnnouncementCard } from '@/components/client/ClientAnnouncementCard'
import { ClientResponses } from '@/components/client/ClientResponses'
import { AnnouncementsBoard } from '@/components/freelancer/AnnouncementsBoard'
import { PageHeader } from '@/components/ui/layout'

const render = (node: ReactElement, lang: 'fr' | 'en' = 'fr') =>
  renderToStaticMarkup(createElement(I18nProvider, { initialLanguage: lang, initialBundle: (lang === 'fr' ? fr : en) as any } as any, node))

const base: any = {
  id: 'A1', title: 'Colis fragile', status: 'PUBLISHED', platform: 'FREELANCER', pricingMode: 'QUOTE',
  pickupAddress: { street: 'Rue 1', city: 'Douala' }, deliveryAddress: { description: 'Marché', city: 'Yaoundé' }, distance: 245.5, duration: 180,
}

describe('briques de la console', () => {
  it('reconnaît un devis (Freelancer) et formate adresses et montants', () => {
    expect(isQuoteAnnouncement({ pricingMode: 'QUOTE' })).toBe(true)
    expect(isQuoteAnnouncement({ platform: 'FREELANCER' })).toBe(true)
    expect(isQuoteAnnouncement({ platform: 'GO', pricingMode: 'FIXED_PRICE' })).toBe(false)
    expect(placeLabel({ street: 'Rue 1', city: 'Douala' })).toBe('Rue 1, Douala')
    expect(placeLabel({ description: 'Marché', city: 'Yaoundé' })).toBe('Marché, Yaoundé')
    expect(placeLabel(null, 'n/a')).toBe('n/a')
    expect(formatAmount(1234567)).toBe('1 234 567')
    expect(formatAmount(null)).toBe('0')
  })

  it('étiquette le mode et traduit l\'état dans les deux langues', () => {
    expect(render(createElement(ModeTag, { quote: true }))).toContain('Freelancer')
    expect(render(createElement(ModeTag, { quote: false }), 'en')).toContain('Go')
    expect(render(createElement(AnnouncementState, { status: 'ASSIGNED' }))).toContain('Assign')
    expect(render(createElement(AnnouncementState, { status: 'DRAFT' }))).toContain('Non publi')
  })

  it('PageHeader : un h1 en serif, ou un h2 pour une section', () => {
    expect(render(createElement(PageHeader, { title: 'Mes annonces', description: 'd' }))).toMatch(/<h1[^>]*font-serif/)
    expect(render(createElement(PageHeader, { title: 'Factures', level: 2 }))).toMatch(/<h2[^>]*font-serif/)
  })

  it('RouteLine et Segmented sont accessibles', () => {
    const route = render(createElement(RouteLine, { from: 'Douala', to: 'Yaoundé' }))
    expect(route).toContain('Douala'); expect(route).toContain('Yaoundé')
    const seg = render(createElement(Segmented, { label: 'Filtre', value: 'A', onChange: () => {}, options: [{ id: 'A', label: 'Toutes' }, { id: 'B', label: 'Go' }] }))
    expect(seg).toContain('role="group"'); expect(seg).toContain('aria-pressed="true"'); expect(seg).toContain('aria-pressed="false"')
  })
})

describe('carte d\'annonce du client', () => {
  const card = (a: any) => render(createElement(ClientAnnouncementCard, { a, index: 0, onDetails: () => {}, onDelete: () => {}, onPublish: () => {} }))

  it('montre titre, trajet, chiffres et « en attente d\'offres » pour un devis sans offre', () => {
    const html = card(base)
    expect(html).toContain('Colis fragile'); expect(html).toContain('Rue 1, Douala'); expect(html).toContain('Marché, Yaoundé')
    expect(html).toContain('245.5'); expect(html).toContain('3'); expect(html).toContain('En attente d')
  })

  it('propose Publier seulement tant que non publiée, et jamais Supprimer une fois assignée', () => {
    expect(card({ ...base, status: 'DRAFT' })).toContain('Publier')
    expect(card({ ...base, status: 'PUBLISHED' })).not.toContain('>Publier<')
    const assigned = card({ ...base, status: 'ASSIGNED', assignedDeliveryPersonFirstName: 'Jo', assignedDeliveryPersonLastName: 'Kamga', assignedDeliveryPersonPhone: '699' })
    expect(assigned).toContain('Jo Kamga'); expect(assigned).not.toContain('>Supprimer<')
  })

  it('affiche le montant d\'une annonce à prix fixe', () => {
    expect(card({ ...base, platform: 'GO', pricingMode: 'FIXED_PRICE', amount: 2500 })).toContain('2 500')
  })
})

describe('états des listes', () => {
  const responses = (p: any) => render(createElement(ClientResponses, { announcements: [], loading: false, error: null, onRetry: () => {}, onView: () => {}, ...p }))

  it('réponses : squelette, erreur avec Réessayer, vide', () => {
    expect(responses({ loading: true })).toContain('aria-busy="true"')
    const err = responses({ error: Object.assign(new Error('boom'), { response: { status: 500 } }) })
    expect(err).toContain('role="alert"'); expect(err).toContain('Réessayer')
    expect(responses({})).toContain('Aucune mission')
  })

  it('réponses : une annonce publiée ouvre « voir les réponses », une assignée non', () => {
    const published = responses({ announcements: [base] })
    expect(published).toContain('Colis fragile'); expect(published).toMatch(/réponses/i)
    expect(responses({ announcements: [{ ...base, status: 'ASSIGNED' }] })).not.toMatch(/Voir les réponses/i)
  })

  const board = (p: any) => render(createElement(AnnouncementsBoard, { announcements: [], loading: false, error: null, onRetry: () => {}, subscribedIds: new Set<string>(), pendingIds: new Set<string>(), onInterest: () => {}, onSubmitOffer: async () => {}, onSupport: () => {}, ...p }))

  it('annonces livreur : squelette, erreur, vide, et bouton « en attente » une fois candidat', () => {
    expect(board({ loading: true })).toContain('aria-busy="true"')
    expect(board({ error: new Error('x') })).toContain('Réessayer')
    expect(board({})).toContain('Aucune annonce')
    const list = board({ announcements: [base, { ...base, id: 'A2', title: 'Sac', platform: 'GO', pricingMode: 'FIXED_PRICE', amount: 1500 }], subscribedIds: new Set(['A1']) })
    expect(list).toContain('Colis fragile'); expect(list).toContain('Sac')
    expect(list).toMatch(/<h1[^>]*font-serif/)
  })
})
