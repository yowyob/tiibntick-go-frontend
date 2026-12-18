import { describe, expect, it } from 'vitest'
import {
  applyMeta, attachmentProblem, canDelete, canEdit, pinnedOf, reactionList, applyRead, buildThread, dayLabel, timeLabel, displayName, initials, markFailed, markSending, mergeMessages,
  optimisticMessage, parseChatEvent, quickReplies, receiptOf, removeLocal, shouldSendTyping,
  TYPING_THROTTLE_MS, unreadCount, type ChatMessage, type ChatSender, type ViewMessage,
} from '@/lib/chat'

const client: ChatSender = { id: 'c1', firstName: 'Awa', lastName: 'Ndiaye', userType: 'CLIENT' }
const driver: ChatSender = { id: 'd1', firstName: 'Jo', lastName: 'Kamga', userType: 'LIVREUR' }

const msg = (id: string, sender: ChatSender, content: string, at: string, readAt: string | null = null): ChatMessage => ({
  id, announcementId: 'a1', senderId: sender.id, content, createdAt: at, readAt, sender,
})

describe('parseChatEvent', () => {
  it('lit message, accusé de lecture et saisie', () => {
    const m = msg('m1', driver, 'Salut', '2026-11-11T10:00:00Z')
    expect(parseChatEvent(JSON.stringify({ type: 'message', message: m }))).toEqual({ type: 'message', message: m })
    expect(parseChatEvent('{"type":"read","actorId":"c1","readAt":"2026-11-11T10:01:00Z"}'))
      .toEqual({ type: 'read', actorId: 'c1', readAt: '2026-11-11T10:01:00Z' })
    expect(parseChatEvent('{"type":"typing","actorId":"d1"}')).toEqual({ type: 'typing', actorId: 'd1' })
  })

  it('ignore le bruit, les événements incomplets et inconnus', () => {
    for (const bad of ['not json', 'null', '{}', '{"type":"message"}', '{"type":"read","actorId":"x"}', '{"type":"zzz"}']) {
      expect(parseChatEvent(bad)).toBeNull()
    }
  })
})

describe('mergeMessages', () => {
  it('trie chronologiquement et déduplique par id (un événement rejoué ne double rien)', () => {
    const a = msg('a', client, '1', '2026-11-11T10:00:00Z')
    const b = msg('b', driver, '2', '2026-11-11T10:01:00Z')
    const once = mergeMessages([], [b, a])
    expect(once.map((m) => m.id)).toEqual(['a', 'b'])
    expect(mergeMessages(once, [a, b, a])).toHaveLength(2)
  })

  it("le message confirmé remplace l'optimiste (même clientKey conservée) sans doublon", () => {
    const opt = optimisticMessage({ clientKey: 'k1', announcementId: 'a1', me: client, content: ' Bonjour ', now: new Date('2026-11-11T10:00:00Z') })
    expect(opt.state).toBe('sending')
    const real = msg('srv-1', client, 'Bonjour', '2026-11-11T10:00:01Z')
    const merged = mergeMessages([opt], [real])
    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({ id: 'srv-1', state: 'sent', clientKey: 'k1' })
  })

  it("deux messages identiques en vol sont confirmés un à un, pas fusionnés", () => {
    const o1 = optimisticMessage({ clientKey: 'k1', announcementId: 'a1', me: client, content: 'ok', now: new Date('2026-11-11T10:00:00Z') })
    const o2 = optimisticMessage({ clientKey: 'k2', announcementId: 'a1', me: client, content: 'ok', now: new Date('2026-11-11T10:00:01Z') })
    const after1 = mergeMessages([o1, o2], [msg('s1', client, 'ok', '2026-11-11T10:00:02Z')])
    expect(after1.filter((m) => m.state === 'sending')).toHaveLength(1)
    const after2 = mergeMessages(after1, [msg('s2', client, 'ok', '2026-11-11T10:00:03Z')])
    expect(after2.map((m) => m.state)).toEqual(['sent', 'sent'])
  })

  it("un message de l'autre partie avec le même texte ne confirme pas mon envoi en cours", () => {
    const opt = optimisticMessage({ clientKey: 'k1', announcementId: 'a1', me: client, content: 'ok' })
    const merged = mergeMessages([opt], [msg('s1', driver, 'ok', '2030-01-01T00:00:00Z')])
    expect(merged).toHaveLength(2)
    expect(merged.find((m) => m.clientKey === 'k1')?.state).toBe('sending')
  })

  it('met à jour un message connu (accusé de lecture reçu par rechargement)', () => {
    const a = msg('a', client, '1', '2026-11-11T10:00:00Z')
    const merged = mergeMessages(mergeMessages([], [a]), [{ ...a, readAt: '2026-11-11T10:05:00Z' }])
    expect(merged).toHaveLength(1)
    expect(merged[0].readAt).toBe('2026-11-11T10:05:00Z')
  })
})

describe('accusés, échec et reprise', () => {
  const base = mergeMessages([], [
    msg('a', client, 'Prix ?', '2026-11-11T10:00:00Z'),
    msg('b', driver, '2500', '2026-11-11T10:01:00Z'),
  ])

  it("applyRead ne marque que les messages de l'autre partie que le lecteur a vus", () => {
    const read = applyRead(base, 'd1', '2026-11-11T10:02:00Z') // le livreur a lu → mes messages (client) sont lus
    expect(read.find((m) => m.id === 'a')?.readAt).toBe('2026-11-11T10:02:00Z')
    expect(read.find((m) => m.id === 'b')?.readAt).toBeNull()
  })

  it('applyRead ne réécrit pas une lecture déjà acquise et ignore les envois en cours', () => {
    const opt = optimisticMessage({ clientKey: 'k', announcementId: 'a1', me: client, content: 'x' })
    const first = applyRead([...base, opt], 'd1', '2026-11-11T10:02:00Z')
    const second = applyRead(first, 'd1', '2026-11-11T10:09:00Z')
    expect(second.find((m) => m.id === 'a')?.readAt).toBe('2026-11-11T10:02:00Z')
    expect(second.find((m) => m.clientKey === 'k')?.readAt).toBeNull()
  })

  it('unreadCount compte les messages reçus non lus seulement', () => {
    expect(unreadCount(base, 'c1')).toBe(1)
    expect(unreadCount(base, 'd1')).toBe(1)
    // quand c1 lit, les messages de d1 passent à lus pour c1 ; ceux de c1 restent non lus pour d1
    const afterClientRead = applyRead(base, 'c1', '2026-11-11T10:03:00Z')
    expect(unreadCount(afterClientRead, 'c1')).toBe(0)
    expect(unreadCount(afterClientRead, 'd1')).toBe(1)
  })

  it('échec → réessai → suppression', () => {
    const opt = optimisticMessage({ clientKey: 'k', announcementId: 'a1', me: client, content: 'x' })
    const failed = markFailed([opt], 'k')
    expect(failed[0].state).toBe('failed')
    expect(receiptOf(failed[0])).toBe('failed')
    expect(markSending(failed, 'k')[0].state).toBe('sending')
    expect(removeLocal(failed, 'k')).toEqual([])
    // un message confirmé n'est jamais rétrogradé en échec
    expect(markFailed(base, 'inconnu')).toEqual(base)
  })

  it('receiptOf distingue envoyé et lu', () => {
    expect(receiptOf(base[0])).toBe('sent')
    expect(receiptOf({ ...base[0], readAt: '2026-11-11T10:05:00Z' })).toBe('read')
    expect(receiptOf({ ...base[0], state: 'sending' })).toBe('sending')
  })
})

describe('buildThread', () => {
  const now = new Date('2026-11-11T12:00:00')
  const at = (d: string, hhmm: string) => new Date(`${d}T${hhmm}:00`).toISOString()

  it('sépare par jour et regroupe les messages consécutifs du même auteur', () => {
    const list = mergeMessages([], [
      msg('1', client, 'a', at('2026-11-10', '09:00')),
      msg('2', client, 'b', at('2026-11-10', '09:01')),
      msg('3', driver, 'c', at('2026-11-10', '09:02')),
      msg('4', driver, 'd', at('2026-11-11', '08:00')),
    ])
    const items = buildThread(list, 'c1', now)
    expect(items.map((i) => i.kind)).toEqual(['day', 'run', 'run', 'day', 'run'])
    const runs = items.filter((i) => i.kind === 'run').map((i: any) => i.run)
    expect(runs[0].messages.map((m: ViewMessage) => m.id)).toEqual(['1', '2'])
    expect(runs[0].mine).toBe(true)
    expect(runs[1].mine).toBe(false)
    expect((items[0] as any).label).toBe('Hier')
    expect((items[3] as any).label).toBe("Aujourd'hui")
  })

  it('coupe une série après plus de 5 minutes de silence', () => {
    const list = mergeMessages([], [
      msg('1', client, 'a', at('2026-11-11', '09:00')),
      msg('2', client, 'b', at('2026-11-11', '09:10')),
    ])
    expect(buildThread(list, 'c1', now).filter((i) => i.kind === 'run')).toHaveLength(2)
  })

  it('conversation vide → aucun élément', () => {
    expect(buildThread([], 'c1', now)).toEqual([])
  })

  it('dayLabel donne une date longue au-delà d\'hier', () => {
    expect(dayLabel(at('2026-11-05', '10:00'), now)).toMatch(/5 novembre/)
  })
})

describe('affichage', () => {
  it('initiales et nom, avec repli', () => {
    expect(initials('Awa', 'Ndiaye')).toBe('AN')
    expect(initials('awa')).toBe('A')
    expect(initials()).toBe('?')
    expect(displayName({ firstName: '', lastName: '', userType: 'LIVREUR' })).toBe('Livreur')
    expect(displayName({ firstName: '', lastName: '', userType: 'CLIENT' })).toBe('Client')
    expect(displayName(driver)).toBe('Jo Kamga')
  })

  it('réponses rapides adaptées au rôle et au prix', () => {
    expect(quickReplies('CLIENT', 2000).some((r) => r.includes('1800'))).toBe(true)
    expect(quickReplies('LIVREUR', 2000).some((r) => r.includes('2200'))).toBe(true)
    expect(quickReplies('CLIENT')).toHaveLength(4)
    expect(quickReplies('LIVREUR')).toHaveLength(4)
  })

  it('la saisie en cours est limitée en débit', () => {
    expect(shouldSendTyping(0, TYPING_THROTTLE_MS)).toBe(true)
    expect(shouldSendTyping(1000, 1000 + TYPING_THROTTLE_MS - 1)).toBe(false)
  })

  it('les libellés suivent la langue', () => {
    const now = new Date('2026-11-11T12:00:00')
    expect(dayLabel('2026-11-05T10:00:00', now, 'en')).toMatch(/5 November/)
    expect(dayLabel('2026-11-05T10:00:00', now, 'fr')).toMatch(/5 novembre/)
    expect(timeLabel('2026-11-11T14:05:00', 'fr')).toMatch(/14[:h]05/)
  })

  it("un échec garde sa raison, un nouvel envoi l'efface", () => {
    const opt = optimisticMessage({ clientKey: 'k', announcementId: 'a1', me: client, content: 'x' })
    const failed = markFailed([opt], 'k', 'chat.err.rate')
    expect(failed[0].failReason).toBe('chat.err.rate')
    expect(markSending(failed, 'k')[0].failReason).toBeUndefined()
  })
})

describe('détails tnt-chat-core (lib/chat)', () => {
  const base = { announcementId: 'A', content: 'Salut', createdAt: new Date().toISOString(), sender: { id: 'c', firstName: 'A', lastName: 'B', userType: 'CLIENT' as const } }
  const view = (o: Partial<ViewMessage>): ViewMessage => ({ id: 'm1', senderId: 'c', state: 'sent', ...base, ...o } as ViewMessage)

  it('refuse un fichier au mauvais type ou trop gros, accepte les types permis', () => {
    expect(attachmentProblem({ type: 'application/zip', size: 10 })).toBe('chat.file.type')
    expect(attachmentProblem({ type: 'image/png', size: 26 * 1024 * 1024 })).toBe('chat.file.size')
    expect(attachmentProblem({ type: 'application/pdf', size: 1000 })).toBeNull()
  })
  it("n'autorise la modification qu'à l'auteur, dans les 15 minutes", () => {
    const now = Date.now()
    expect(canEdit(view({}), 'c', now)).toBe(true)
    expect(canEdit(view({}), 'autre', now)).toBe(false)
    expect(canEdit(view({ createdAt: new Date(now - 16 * 60_000).toISOString() }), 'c', now)).toBe(false)
    expect(canEdit(view({ removed: true }), 'c', now)).toBe(false)
    expect(canDelete(view({ removed: true }), 'c')).toBe(false)
  })
  it('fusionne les détails par identifiant et ordonne les réactions', () => {
    const [m] = applyMeta([view({})], new Map([['m1', { pinned: true, reactions: { '👍': 1, '✅': 3, '❤️': 0 }, replyToId: 'm0' }]]))
    expect(m).toMatchObject({ pinned: true, replyToId: 'm0' })
    expect(reactionList(m)).toEqual([['✅', 3], ['👍', 1]])
    expect(pinnedOf([m, view({ id: 'm2' })])).toHaveLength(1)
  })
  it('décode les évènements édité / fermé du flux', () => {
    expect(parseChatEvent(JSON.stringify({ type: 'closed' }))).toEqual({ type: 'closed' })
    expect(parseChatEvent(JSON.stringify({ type: 'reaction', message: { id: 'm1' } }))).toMatchObject({ type: 'reaction' })
  })
})
