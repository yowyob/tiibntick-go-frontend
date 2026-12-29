import { beforeEach, describe, expect, it } from 'vitest'
import { buildThread, mergeMessages, snippet, type ViewMessage } from '@/lib/chat'
import {
  blockKey,
  blockSecondsFrom,
  chatSelfId,
  DEFAULT_BLOCK_SECONDS,
  errorCodeOf,
  forgetBlock,
  formatCountdown,
  forwardTargets,
  handoverProblemKey,
  isFinalCodeError,
  isParcelChatUnavailable,
  normalizeParcelMessage,
  normalizeParties,
  normalizeRevealed,
  parcelCodeErrorKey,
  readHandoverProblem,
  remainingBlockSeconds,
  rememberBlock,
  sendableKind,
  targetBody,
} from '@/lib/parcelCodes'
import { isTransportError } from '@/lib/offlineQueue'
import { driverSteps } from '@/services/deliveryLifecycle'

const err = (status: number | undefined, data?: unknown, headers?: Record<string, string>) =>
  status === undefined ? new Error('Network Error') : Object.assign(new Error('x'), { response: { status, data, headers } })

describe('refus d’un code de remise (saisie du livreur)', () => {
  it('400 INVALID_HANDOVER_CODE = code incorrect', () => {
    expect(readHandoverProblem(err(400, { code: 'INVALID_HANDOVER_CODE' }))).toEqual({ kind: 'INVALID' })
  })

  it('429 HANDOVER_CODE_BLOCKED = bloqué, durée lue dans le message sinon 15 minutes', () => {
    expect(readHandoverProblem(err(429, { code: 'HANDOVER_CODE_BLOCKED', message: 'Trop de codes incorrects : cette étape est bloquée, réessayez dans 12 minute(s).' })))
      .toEqual({ kind: 'BLOCKED', retryAfterSeconds: 720 })
    expect(readHandoverProblem(err(429, { code: 'HANDOVER_CODE_BLOCKED' }))).toEqual({ kind: 'BLOCKED', retryAfterSeconds: DEFAULT_BLOCK_SECONDS })
    expect(blockSecondsFrom(err(429, { code: 'HANDOVER_CODE_BLOCKED' }, { 'retry-after': '90' }))).toBe(90)
  })

  describe('durée du blocage : le corps du Core d’abord, puis l’en-tête, puis la phrase, puis 15 minutes', () => {
    const blocked = (data: Record<string, unknown>, headers?: Record<string, string>) => err(429, { code: 'HANDOVER_CODE_BLOCKED', ...data }, headers)

    it('retryAfterSeconds du corps prime sur l’en-tête et sur la phrase', () => {
      expect(readHandoverProblem(blocked({ retryAfterSeconds: 754, message: 'réessayez dans 12 minute(s).' }, { 'retry-after': '90' })))
        .toEqual({ kind: 'BLOCKED', retryAfterSeconds: 754 })
    })

    it('sans champ dans le corps, l’en-tête Retry-After (en secondes) est lu', () => {
      expect(blockSecondsFrom(blocked({ message: 'réessayez dans 12 minute(s).' }, { 'retry-after': '45' }))).toBe(45)
      expect(blockSecondsFrom(blocked({}, { 'Retry-After': '30' }))).toBe(30)
    })

    it('lit aussi un en-tête exposé par get() (AxiosHeaders) et un champ de ProblemDetail', () => {
      const e = Object.assign(new Error('x'), { response: { status: 429, data: { code: 'HANDOVER_CODE_BLOCKED' }, headers: { get: (k: string) => (k === 'retry-after' ? '120' : undefined) } } })
      expect(blockSecondsFrom(e)).toBe(120)
      expect(blockSecondsFrom(blocked({ properties: { retryAfterSeconds: 200 } }))).toBe(200)
    })

    it('ni champ, ni en-tête : la phrase (au moins une minute), puis 15 minutes', () => {
      expect(blockSecondsFrom(blocked({ message: 'réessayez dans 3 minute(s).' }))).toBe(180)
      expect(blockSecondsFrom(blocked({}))).toBe(DEFAULT_BLOCK_SECONDS)
    })

    it('une valeur absurde (0, négative, texte, plus d’un jour) est ignorée au profit du repli suivant', () => {
      expect(blockSecondsFrom(blocked({ retryAfterSeconds: 0 }, { 'retry-after': '60' }))).toBe(60)
      expect(blockSecondsFrom(blocked({ retryAfterSeconds: -5 }))).toBe(DEFAULT_BLOCK_SECONDS)
      expect(blockSecondsFrom(blocked({ retryAfterSeconds: 'bientôt' }))).toBe(DEFAULT_BLOCK_SECONDS)
      expect(blockSecondsFrom(blocked({ retryAfterSeconds: 10_000_000 }))).toBe(DEFAULT_BLOCK_SECONDS)
      expect(blockSecondsFrom(blocked({}, { 'retry-after': 'Wed, 21 Oct 2026 07:28:00 GMT' }))).toBe(DEFAULT_BLOCK_SECONDS)
    })

    it('un nombre décimal est arrondi à la seconde supérieure', () => {
      expect(blockSecondsFrom(blocked({ retryAfterSeconds: 59.2 }))).toBe(60)
    })
  })

  it('409 NOT_DESTINATION_RELAY et 403 IDENTITY_REQUIRED', () => {
    expect(readHandoverProblem(err(409, { code: 'NOT_DESTINATION_RELAY' }))).toEqual({ kind: 'NOT_DESTINATION_RELAY' })
    expect(readHandoverProblem(err(403, { code: 'IDENTITY_REQUIRED', scope: 'DELIVERY' }))).toEqual({ kind: 'IDENTITY_REQUIRED' })
  })

  it('400 sans corps = code manquant, sauf si un code a bien été envoyé', () => {
    expect(readHandoverProblem(err(400))).toEqual({ kind: 'MISSING' })
    expect(readHandoverProblem(err(400), { codeSent: true })).toBeNull()
  })

  it('toute autre erreur n’est pas un refus de code, et chaque refus a son message', () => {
    expect(readHandoverProblem(err(500, { code: 'X' }))).toBeNull()
    expect(readHandoverProblem(err(undefined))).toBeNull()
    expect(readHandoverProblem(err(400, { code: 'AUTRE' }))).toBeNull()
    for (const p of [{ kind: 'INVALID' }, { kind: 'BLOCKED', retryAfterSeconds: 1 }, { kind: 'NOT_DESTINATION_RELAY' }, { kind: 'IDENTITY_REQUIRED' }, { kind: 'MISSING' }] as const) {
      expect(handoverProblemKey(p)).toMatch(/^parcel\.handover\.err_/)
    }
  })

  it('lit le code d’erreur aussi dans properties.code', () => {
    expect(errorCodeOf(err(400, { properties: { code: 'INVALID_HANDOVER_CODE' } }))).toBe('INVALID_HANDOVER_CODE')
  })

  it('un blocage décidé par le Core n’est PAS une panne réseau : rien n’est rangé en file pour être rejoué', () => {
    expect(isTransportError(err(429, { code: 'HANDOVER_CODE_BLOCKED' }))).toBe(false)
    expect(isTransportError(err(429, { message: 'trop vite' }))).toBe(true)
    expect(isTransportError(err(503))).toBe(true)
    expect(isTransportError(err(undefined))).toBe(true)
  })
})

describe('compte à rebours d’un blocage', () => {
  beforeEach(() => forgetBlock(blockKey('D1', 'DEPOSIT')))

  it('décompte les secondes jusqu’à la levée, par livraison et par étape', () => {
    const key = blockKey('D1', 'DEPOSIT')
    rememberBlock(key, 900, 1_000_000)
    expect(remainingBlockSeconds(key, 1_000_000)).toBe(900)
    expect(remainingBlockSeconds(key, 1_000_000 + 899_001)).toBe(1)
    expect(remainingBlockSeconds(blockKey('D1', 'EXIT'), 1_000_000)).toBe(0)
    expect(remainingBlockSeconds(blockKey('D2', 'DEPOSIT'), 1_000_000)).toBe(0)
    expect(remainingBlockSeconds(key, 1_000_000 + 900_000)).toBe(0)
    expect(remainingBlockSeconds(key, 1_000_000)).toBe(0) // levé : oublié
  })

  it('s’écrit en minutes:secondes', () => {
    expect(formatCountdown(900)).toBe('15:00')
    expect(formatCountdown(61)).toBe('1:01')
    expect(formatCountdown(-3)).toBe('0:00')
  })
})

describe('étapes du livreur : quel code est demandé', () => {
  it('retrait, livraison, dépôt au relais et sortie du relais portent chacun leur code', () => {
    expect(driverSteps('ASSIGNED')[0]).toMatchObject({ to: 'PICKED_UP', needsCode: true, codeKind: 'PICKUP' })
    expect(driverSteps('IN_TRANSIT', { destinationRelayPointId: 'R1' }).find((s) => s.to === 'AT_RELAY_HUB')).toMatchObject({ needsCode: true, codeKind: 'DEPOSIT', relayPointId: 'R1' })
    expect(driverSteps('IN_TRANSIT')[0]).toMatchObject({ to: 'DELIVERED', needsCode: true, codeKind: 'DELIVERY' })
    const atRelay = driverSteps('AT_RELAY_HUB')
    expect(atRelay.find((s) => s.to === 'IN_TRANSIT')).toMatchObject({ needsCode: true, codeKind: 'EXIT' })
    // La dernière étape depuis le relais n’a pas de code côté Core.
    expect(atRelay.find((s) => s.to === 'OUT_FOR_DELIVERY')?.needsCode).toBeFalsy()
    expect(driverSteps('OUT_FOR_DELIVERY')[0]).toMatchObject({ to: 'DELIVERED', codeKind: 'DELIVERY' })
  })
})

const PARTIES = {
  deliveryId: 'D1', needId: 'N1', status: 'IN_TRANSIT', myRoles: ['CLIENT'],
  others: [
    { key: 'u-courier', role: 'FREELANCER', name: ' Jo Kamga ' },
    { key: 'u-recipient', role: 'RECIPIENT', name: 'Awa' },
    { key: 'rp-1', role: 'RELAY', name: 'Relais Akwa' },
  ],
}

describe('interlocuteurs du colis', () => {
  it('normalise la réponse de /parties', () => {
    const p = normalizeParties(PARTIES)
    expect(p).toMatchObject({ deliveryId: 'D1', needId: 'N1', status: 'IN_TRANSIT', myRoles: ['CLIENT'] })
    expect(p.others[0]).toEqual({ key: 'u-courier', role: 'FREELANCER', name: 'Jo Kamga' })
    expect(normalizeParties({ data: PARTIES }).deliveryId).toBe('D1')
    expect(normalizeParties({}).others).toEqual([])
  })

  it('le propriétaire envoie le retrait au livreur et la livraison au destinataire, jamais le contraire', () => {
    const p = normalizeParties(PARTIES)
    expect(sendableKind(p, p.others[0])).toBe('PICKUP')
    expect(sendableKind(p, p.others[1])).toBe('DELIVERY')
    expect(sendableKind(p, p.others[2])).toBeNull()
    expect(sendableKind({ myRoles: ['FREELANCER'] }, p.others[1])).toBeNull()
    expect(sendableKind({ myRoles: ['RECIPIENT'] }, p.others[0])).toBeNull()
  })

  it('seul le destinataire transfère, au livreur ou au point relais', () => {
    expect(forwardTargets(normalizeParties(PARTIES))).toEqual([])
    const asRecipient = normalizeParties({ ...PARTIES, myRoles: ['RECIPIENT'], others: [PARTIES.others[0], PARTIES.others[2], { key: 'u-owner', role: 'CLIENT', name: 'Marc' }] })
    expect(forwardTargets(asRecipient).map((p) => p.role)).toEqual(['FREELANCER', 'RELAY'])
  })

  it('désigne le destinataire d’un code : une personne par toUserId, un guichet par toRelayPointId', () => {
    expect(targetBody({ key: 'u1', role: 'FREELANCER' })).toEqual({ toUserId: 'u1' })
    expect(targetBody({ key: 'rp1', role: 'RELAY' })).toEqual({ toRelayPointId: 'rp1' })
  })

  it('l’entrée est masquée quand la messagerie n’existe pas pour ce colis, pas sur une simple panne', () => {
    expect(isParcelChatUnavailable(err(409, { code: 'PARCEL_WITHOUT_NEED' }))).toBe(true)
    expect(isParcelChatUnavailable(err(404, { code: 'PARCEL_NOT_FOUND' }))).toBe(true)
    expect(isParcelChatUnavailable(err(403))).toBe(true)
    expect(isParcelChatUnavailable(err(500))).toBe(false)
    // Un compte sanctionné ou une identité à vérifier n'est pas « pas de messagerie » : la bannière l'explique.
    expect(isParcelChatUnavailable(err(403, { code: 'ACCOUNT_SUSPENDED' }))).toBe(false)
    expect(isParcelChatUnavailable(err(403, { code: 'IDENTITY_REQUIRED' }))).toBe(false)
    expect(isParcelChatUnavailable(err(undefined))).toBe(false)
  })
})

describe('messages du colis', () => {
  const raw = (over: Record<string, unknown>) => ({ id: 'm1', senderId: 'u1', kind: 'TEXT', content: 'Bonjour', createdAt: '2026-12-24T10:00:00Z', sender: { id: 'u1', firstName: 'Jo', lastName: 'K', role: 'FREELANCER' }, ...over })

  it('un message CODE ne garde jamais le contenu reçu : repère neutre, même si le Core envoyait autre chose', () => {
    const m = normalizeParcelMessage(raw({ kind: 'CODE', content: '123456' }), 'D1')
    expect(m.kind).toBe('CODE')
    expect(m.content).toBe('[code]')
    expect(JSON.stringify(m)).not.toContain('123456')
  })

  it('un message CODE ne s’affiche jamais dans un aperçu ni une citation', () => {
    const m = normalizeParcelMessage(raw({ kind: 'CODE', content: '[code]' }), 'D1')
    expect(snippet(m)).toBe('Code de remise')
    expect(snippet(m)).not.toContain('[code]')
  })

  it('le livreur se reconnaît (FREELANCER → LIVREUR), les autres gardent leur rôle', () => {
    expect(normalizeParcelMessage(raw({}), 'D1').sender.userType).toBe('LIVREUR')
    expect(normalizeParcelMessage(raw({ sender: { id: 'x', role: 'RECIPIENT' } }), 'D1').sender.userType).toBe('RECIPIENT')
  })

  it('une trace de la plateforme devient une ligne à part, sans auteur', () => {
    const list: ViewMessage[] = mergeMessages([], [
      normalizeParcelMessage(raw({ id: 'a' }), 'D1'),
      normalizeParcelMessage(raw({ id: 'b', kind: 'SYSTEM', content: 'Code de retrait transmis par la plateforme.', createdAt: '2026-12-24T10:00:30Z' }), 'D1'),
      normalizeParcelMessage(raw({ id: 'c', createdAt: '2026-12-24T10:01:00Z' }), 'D1'),
    ])
    const items = buildThread(list, 'me', new Date('2026-12-24T12:00:00Z'))
    expect(items.map((i) => i.kind)).toEqual(['day', 'run', 'system', 'run'])
  })
})

describe('refus d’envoi, de transfert ou de lecture d’un code', () => {
  it.each([
    [409, 'REMOTE_SEND_NOT_ACKNOWLEDGED', 'parcel.err.remote_not_acknowledged'],
    [403, 'CODE_NOT_YOURS', 'parcel.err.code_not_yours'],
    [409, 'STEP_ALREADY_DONE', 'parcel.err.step_already_done'],
    [404, 'PARCEL_NOT_FOUND', 'parcel.err.parcel_not_found'],
    [409, 'PARCEL_WITHOUT_NEED', 'parcel.err.parcel_without_need'],
    [409, 'RECIPIENT_HAS_NO_ACCOUNT', 'parcel.err.recipient_has_no_account'],
    [403, 'DELIVERY_CODE_ONLY_FOR_RECIPIENT', 'parcel.err.delivery_code_only_recipient'],
    [403, 'WRONG_CODE_RECIPIENT', 'parcel.err.wrong_code_recipient'],
    [403, 'CODE_NOT_FORWARDABLE', 'parcel.err.code_not_forwardable'],
    [403, 'IDENTITY_REQUIRED', 'parcel.err.identity'],
  ])('%s %s → %s', (status, code, key) => {
    expect(parcelCodeErrorKey(err(status, { code }))).toBe(key)
  })

  it('sans code connu : selon le statut', () => {
    expect(parcelCodeErrorKey(err(undefined))).toBe('parcel.err.offline')
    expect(parcelCodeErrorKey(err(403))).toBe('parcel.err.forbidden')
    expect(parcelCodeErrorKey(err(429))).toBe('parcel.err.rate')
    expect(parcelCodeErrorKey(err(500))).toBe('parcel.err.generic')
  })

  it('un refus du Core (4xx) n’a pas de « Réessayer » ; une panne si', () => {
    expect(isFinalCodeError(err(409, { code: 'STEP_ALREADY_DONE' }))).toBe(true)
    expect(isFinalCodeError(err(500))).toBe(false)
    expect(isFinalCodeError(err(undefined))).toBe(false)
    expect(isFinalCodeError(err(429))).toBe(false)
  })
})

describe('lecture d’un code', () => {
  it('étape ouverte : le code ; étape terminée : plus de code', () => {
    expect(normalizeRevealed({ messageId: 'm1', deliveryId: 'D1', kind: 'DEPOSIT', state: 'OPEN', code: '654321' })).toEqual({ messageId: 'm1', deliveryId: 'D1', kind: 'DEPOSIT', state: 'OPEN', code: '654321' })
    expect(normalizeRevealed({ messageId: 'm1', deliveryId: 'D1', kind: 'EXIT', state: 'DONE', code: '654321' }).code).toBeNull()
    expect(normalizeRevealed({ messageId: 'm1', kind: 'PICKUP', state: 'OPEN', code: null }).code).toBeNull()
  })
})

describe('chatSelfId : l’identifiant que le Core met dans senderId', () => {
  const SUB = '3f2b8c1e-5a47-4d0e-9b7a-1c2d3e4f5a6b'
  const jwt = (claims: Record<string, unknown>) => `e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`

  it('le sub du jeton d’abord, jamais le claim actor', () => {
    expect(chatSelfId({ token: jwt({ sub: SUB, actor: '99999999-aaaa-4bbb-8ccc-dddddddddddd' }), accountUserId: 'autre', sessionUserId: 'encore' })).toBe(SUB)
    expect(chatSelfId({ token: `  ${jwt({ sub: SUB })}  ` })).toBe(SUB)
  })

  it('sans jeton lisible ou sans sub valide : userId du compte, puis identifiant de session, puis vide', () => {
    expect(chatSelfId({ token: 'pas-un-jeton', accountUserId: 'acc', sessionUserId: 'ses' })).toBe('acc')
    expect(chatSelfId({ token: jwt({ sub: 'pas-un-uuid' }), accountUserId: '', sessionUserId: 'ses' })).toBe('ses')
    expect(chatSelfId({ token: null })).toBe('')
  })
})
