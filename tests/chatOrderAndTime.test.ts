import { describe, expect, it } from 'vitest'
import { buildThread, dayLabel, mergeMessages, messageTime, optimisticMessage, parseChatEvent, timeLabel, type ChatMessage, type ChatSender } from '@/lib/chat'
import { normalizeParcelMessage } from '@/lib/parcelCodes'

const client: ChatSender = { id: 'c1', firstName: 'Awa', lastName: 'Ndiaye', userType: 'CLIENT' }
const driver: ChatSender = { id: 'd1', firstName: 'Jo', lastName: 'Kamga', userType: 'LIVREUR' }
const m = (id: string, sender: ChatSender, content: string, createdAt: string): ChatMessage => ({ id, announcementId: 'a', senderId: sender.id, content, createdAt, readAt: null, sender })

// Événement réel du flux du Core (capturé sur un Core local) : instants en secondes avec décimales.
const wire = (id: string, senderId: string, content: string, createdAt: number) =>
  JSON.stringify({ type: 'message', message: { id, contextType: 'NEGOTIATION', senderId, kind: 'TEXT', content, createdAt, sender: { id: senderId, firstName: 'A', lastName: 'B', role: 'FREELANCER' } } })

describe('messages reçus en direct', () => {
  it('lisent les secondes du Core : jamais janvier 1970', () => {
    const ev = parseChatEvent(wire('x', 'd1', 'salut', 1798740653.737210437))
    expect(ev?.type === 'message' && ev.message.createdAt).toBe('2026-12-31T18:10:53.737Z')
  })
  it('convertissent aussi l\'accusé de lecture', () => {
    const ev = parseChatEvent(JSON.stringify({ type: 'read', actorId: 'c1', readAt: 1798740700.5 }))
    expect(ev).toEqual({ type: 'read', actorId: 'c1', readAt: '2026-12-31T18:11:40.500Z' })
  })
  it('un message du flux et le même message de la liste se confondent (même id, même heure)', () => {
    const listed = m('x', driver, 'salut', '2026-12-31T18:10:53.737Z')
    const streamed = parseChatEvent(wire('x', 'd1', 'salut', 1798740653.737210437))
    const merged = mergeMessages([{ ...listed, state: 'sent' }], [(streamed as { message: ChatMessage }).message])
    expect(merged).toHaveLength(1)
    expect(merged[0].createdAt).toBe('2026-12-31T18:10:53.737Z')
  })
  it('message du colis : secondes converties, lecture et modification aussi', () => {
    const n = normalizeParcelMessage({ id: 'p', senderId: 'd1', content: 'x', createdAt: 1798740653.7, readAt: 1798740660, editedAt: 1798740670, sender: { id: 'd1', role: 'FREELANCER' } }, 'dl')
    expect(n.createdAt).toBe('2026-12-31T18:10:53.700Z')
    expect(n.readAt).toBe('2026-12-31T18:11:00.000Z')
    expect(n.editedAt).toBe('2026-12-31T18:11:10.000Z')
  })
})

describe('ordre d\'envoi', () => {
  it('trie par heure d\'envoi quelle que soit l\'ordre d\'arrivée (liste puis flux)', () => {
    const out = mergeMessages([], [m('3', client, 'trois', '2026-12-31T10:00:03Z'), m('1', driver, 'un', '2026-12-31T10:00:01Z')])
    const merged = mergeMessages(out, [m('2', client, 'deux', '2026-12-31T10:00:02Z')])
    expect(merged.map((x) => x.content)).toEqual(['un', 'deux', 'trois'])
  })
  it('à la même milliseconde, garde l\'ordre d\'arrivée (pas l\'ordre des identifiants)', () => {
    const same = '2026-12-31T10:00:00.000Z'
    const merged = mergeMessages([], [m('zzz', client, 'premier', same), m('aaa', client, 'second', same), m('mmm', client, 'troisième', same)])
    expect(merged.map((x) => x.content)).toEqual(['premier', 'second', 'troisième'])
  })
  it('un message en cours d\'envoi reste en bas, même si l\'horloge de l\'appareil retarde sur celle du Core', () => {
    const behind = new Date('2026-12-31T09:59:00Z')
    const pending = optimisticMessage({ clientKey: 'k', announcementId: 'a', me: client, content: 'envoi', now: behind })
    const merged = mergeMessages([pending], [m('1', driver, 'reçu', '2026-12-31T10:00:00Z')])
    expect(merged.map((x) => x.content)).toEqual(['reçu', 'envoi'])
  })
  it('un instant illisible passe à la fin et ne casse pas le tri', () => {
    expect(messageTime('n\'importe quoi')).toBe(Number.POSITIVE_INFINITY)
    const merged = mergeMessages([], [m('1', driver, 'ok', '2026-12-31T10:00:00Z'), m('2', driver, 'bizarre', 'pas une date'), m('3', driver, 'ok2', '2026-12-31T10:00:05Z')])
    expect(merged.map((x) => x.content)).toEqual(['ok', 'ok2', 'bizarre'])
  })
  it('à la confirmation, le message prend l\'heure du Core et se range à sa place', () => {
    const pending = optimisticMessage({ clientKey: 'k', announcementId: 'a', me: client, content: 'envoi', now: new Date('2026-12-31T10:00:09Z') })
    const merged = mergeMessages([m('1', driver, 'avant', '2026-12-31T10:00:00Z') as never, pending], [m('2', client, 'envoi', '2026-12-31T10:00:02Z'), m('3', driver, 'après', '2026-12-31T10:00:04Z')])
    expect(merged.map((x) => x.content)).toEqual(['avant', 'envoi', 'après'])
    expect(merged[1].clientKey).toBe('k')
  })
})

describe('heures et jours affichés', () => {
  it('l\'heure d\'un message est la même que le jour de son groupe, en fuseau local', () => {
    const iso = '2026-12-31T18:10:53.737Z'
    const d = new Date(iso)
    const hh = String(d.getHours()).padStart(2, '0')
    expect(timeLabel(iso, 'fr')).toContain(`${hh}:`)
    const thread = buildThread([{ ...m('1', client, 'a', iso), state: 'sent' }], 'c1', new Date(iso))
    expect(thread[0]).toMatchObject({ kind: 'day' })
  })
  it('lit aussi des secondes du Core directement (jamais « Invalid Date » ni 1970)', () => {
    expect(timeLabel(1798740653.7 as never, 'fr')).not.toMatch(/Invalid|NaN/)
    expect(dayLabel(1798740653.7 as never, new Date('2027-06-01T00:00:00Z'), 'fr')).not.toMatch(/1970/)
  })
  it('un message envoyé après minuit change de jour et le séparateur le dit', () => {
    const items = buildThread([
      { ...m('1', client, 'hier', '2026-12-30T12:00:00Z'), state: 'sent' as const },
      { ...m('2', client, 'aujourd\'hui', '2026-12-31T12:00:00Z'), state: 'sent' as const },
    ], 'c1', new Date('2026-12-31T15:00:00Z'))
    expect(items.filter((i) => i.kind === 'day')).toHaveLength(2)
  })
})
