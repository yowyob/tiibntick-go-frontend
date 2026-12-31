import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChatThreadView } from '@/components/chat/ChatThreadView'
import { I18nProvider } from '@/context/I18nContext'
import fr from '@/locales/fr.json'
import { mergeMessages, optimisticMessage, markFailed, applyRead, type ChatMessage, type ChatSender } from '@/lib/chat'

const client: ChatSender = { id: 'c1', firstName: 'Awa', lastName: 'Ndiaye', userType: 'CLIENT' }
const driver: ChatSender = { id: 'd1', firstName: 'Jo', lastName: 'Kamga', userType: 'LIVREUR' }
const m = (id: string, s: ChatSender, content: string, at: string): ChatMessage =>
  ({ id, announcementId: 'a', senderId: s.id, content, createdAt: at, readAt: null, sender: s })

const render = (props: Parameters<typeof ChatThreadView>[0]) =>
  renderToStaticMarkup(
    createElement(I18nProvider, { initialLanguage: 'fr', initialBundle: fr as any } as any, createElement(ChatThreadView, props)),
  )

describe('ChatThreadView', () => {
  it("affiche l'invitation à négocier quand la conversation est vide", () => {
    const html = render({ messages: [], me: 'c1', peerName: 'Jo Kamga' })
    expect(html).toContain('data-testid="chat-empty"')
    expect(html).toContain('Jo Kamga')
  })

  it('affiche un squelette pendant le premier chargement', () => {
    expect(render({ messages: [], me: 'c1', peerName: 'Jo', loading: true })).toContain('data-testid="chat-loading"')
  })

  it("montre l'autre partie avec son nom et son rôle, pas moi, et le séparateur de jour", () => {
    const list = mergeMessages([], [m('1', driver, 'Je peux à 2500', '2026-11-11T10:00:00Z'), m('2', client, 'OK', '2026-11-11T10:01:00Z')])
    const html = render({ messages: list, me: 'c1', peerName: 'Jo', now: new Date('2026-11-11T12:00:00Z') })
    expect(html).toContain('Jo Kamga')
    expect(html).toContain('Livreur')
    expect(html).not.toContain('Awa Ndiaye')
    expect(html).toContain('data-testid="day-separator"')
    expect(html).toContain('Je peux à 2500')
  })

  it('accusé « Lu » après lecture, « Envoi en cours » puis action de reprise en cas d\'échec', () => {
    let list = mergeMessages([], [m('1', client, 'Prix ?', '2026-11-11T10:00:00Z')])
    expect(render({ messages: list, me: 'c1', peerName: 'Jo' })).toContain('aria-label="Envoyé"')
    list = applyRead(list, 'd1', '2026-11-11T10:02:00Z')
    expect(render({ messages: list, me: 'c1', peerName: 'Jo' })).toContain('aria-label="Lu"')

    const opt = optimisticMessage({ clientKey: 'k', announcementId: 'a', me: client, content: 'Encore', now: new Date('2026-11-11T10:03:00Z') })
    expect(render({ messages: [opt], me: 'c1', peerName: 'Jo' })).toContain('Envoi en cours')
    const failed = render({ messages: markFailed([opt], 'k'), me: 'c1', peerName: 'Jo' })
    expect(failed).toContain('Réessayer')
    expect(failed).toContain('Supprimer')
  })

  it("affiche l'indicateur de saisie de l'autre partie", () => {
    const list = mergeMessages([], [m('1', driver, 'Salut', '2026-11-11T10:00:00Z')])
    expect(render({ messages: list, me: 'c1', peerName: 'Jo', peerTyping: true })).toContain('data-testid="typing-indicator"')
    expect(render({ messages: list, me: 'c1', peerName: 'Jo', peerTyping: false })).not.toContain('typing-indicator')
  })

  it("dit pourquoi l'envoi a échoué et ne propose plus « Réessayer » pour un refus définitif", () => {
    const opt = optimisticMessage({ clientKey: 'k', announcementId: 'a', me: client, content: 'Bonjour' })
    const closed = render({ messages: markFailed([opt], 'k', 'chat.err.closed'), me: 'c1', peerName: 'Jo' })
    expect(closed).toContain('Cette conversation est fermée.')
    expect(closed).not.toContain('Réessayer')
    expect(closed).toContain('Supprimer')
    const rate = render({ messages: markFailed([opt], 'k', 'chat.err.rate'), me: 'c1', peerName: 'Jo' })
    expect(rate).toContain('Vous écrivez trop vite')
    expect(rate).toContain('Réessayer')
  })

  it('affiche une erreur de chargement avec « Réessayer », sauf pour un accès refusé', () => {
    const err = render({ messages: [], me: 'c1', peerName: 'Jo', loadError: 'chat.err.offline', onReload: () => {} })
    expect(err).toContain('data-testid="chat-error"')
    expect(err).toContain('Impossible de charger la conversation.')
    expect(err).toContain('Réessayer')
    const denied = render({ messages: [], me: 'c1', peerName: 'Jo', loadError: 'chat.err.forbidden', onReload: () => {} })
    expect(denied).toContain("pas accessible avec ce compte")
    expect(denied).not.toContain('Réessayer')
    // des messages déjà affichés ne sont jamais remplacés par l'erreur
    const list = mergeMessages([], [m('1', driver, 'Je peux à 2500', '2026-11-11T10:00:00Z')])
    expect(render({ messages: list, me: 'c1', peerName: 'Jo', loadError: 'chat.err.offline' })).not.toContain('chat-error')
  })
})

describe('ChatThreadView : traces de la plateforme', () => {
  const trace = (content: string) => ({ ...m('s1', client, content, '2026-12-24T10:00:00Z'), kind: 'SYSTEM' as const, state: 'sent' as const })

  it('la trace d’envoi de code, écrite en français par le Core, se lit dans la langue de la personne', async () => {
    const en = (await import('@/locales/en.json')).default
    const html = renderToStaticMarkup(createElement(I18nProvider, { initialLanguage: 'en', initialBundle: en as any } as any,
      createElement(ChatThreadView, { messages: [trace('Code de livraison transmis par la plateforme.')], me: 'c1', peerName: 'Jo' })))
    expect(html).toContain('Delivery code passed on by the platform.')
    expect(html).not.toContain('transmis par la plateforme')
  })

  it('en français elle reste telle quelle, et une autre trace n’est jamais modifiée', () => {
    const fr1 = render({ messages: [trace('Code de sortie transmis par la plateforme.')], me: 'c1', peerName: 'Jo' })
    expect(fr1).toContain('Code de sortie transmis par la plateforme.')
    const other = render({ messages: [trace('La conversation est close.')], me: 'c1', peerName: 'Jo' })
    expect(other).toContain('La conversation est close.')
  })

  it("chaque message d'un même groupe montre sa propre heure, avec la date complète en info-bulle", () => {
    const at = ['2026-11-11T10:00:00Z', '2026-11-11T10:03:00Z', '2026-11-11T10:06:00Z']
    const list = mergeMessages([], at.map((t, i) => m(String(i), driver, `msg${i}`, t)))
    const html = render({ messages: list, me: 'c1', peerName: 'Jo', now: new Date('2026-11-11T12:00:00Z') })
    const hhmm = at.map((t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))
    for (const h of hhmm) expect(html).toContain(h)
    expect(html).toContain('title="')
    expect(html).toMatch(/novembre 2026/)
  })
})
