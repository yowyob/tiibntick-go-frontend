import { describe, expect, it } from 'vitest'
import {
  createMemoryStore, enqueueStatus, flushQueue, isStuck, isTransportError, MAX_ATTEMPTS, opTypeFor, scrubCodes, PROOF_TTL_MS,
  pending, pendingLabel, summaryMessage, toPushRequest, type FlushDeps, type LocalProof,
} from '@/lib/offlineQueue'

let n = 0
const id = () => `id-${++n}`

describe('enqueueStatus', () => {
  it("numérote les opérations dans l'ordre et choisit le type Core", async () => {
    const store = createMemoryStore()
    const a = await enqueueStatus(store, { deliveryId: 'D1', status: 'PICKED_UP', confirmationCode: '123456', newId: id, now: 1000 })
    const b = await enqueueStatus(store, { deliveryId: 'D1', status: 'IN_TRANSIT', newId: id, now: 2000 })
    const c = await enqueueStatus(store, { deliveryId: 'D1', status: 'DELIVERED', confirmationCode: '654321', newId: id, now: 3000 })
    expect([a, b, c].map((o) => o.sequenceNumber)).toEqual([1, 2, 3])
    expect([a, b, c].map((o) => o.type)).toEqual(['MISSION_STATUS_UPDATE', 'MISSION_STATUS_UPDATE', 'DELIVERY_CONFIRMATION'])
    expect((await pending(store)).map((o) => o.id)).toEqual([a.id, b.id, c.id])
    expect(a.payload).toMatchObject({ status: 'PICKED_UP', confirmationCode: '123456' })
    expect(a.attempts).toBe(0)
  })

  it('un dépôt en point relais devient un HUB_DEPOSIT', () => {
    expect(opTypeFor('AT_RELAY_POINT', 'R1')).toBe('HUB_DEPOSIT')
    expect(opTypeFor('DELIVERED')).toBe('DELIVERY_CONFIRMATION')
    expect(opTypeFor('FAILED')).toBe('MISSION_STATUS_UPDATE')
  })

  it('la numérotation continue après un envoi partiel', async () => {
    const store = createMemoryStore()
    const a = await enqueueStatus(store, { deliveryId: 'D1', status: 'PICKED_UP', newId: id })
    await enqueueStatus(store, { deliveryId: 'D1', status: 'IN_TRANSIT', newId: id })
    await store.remove([a.id])
    const c = await enqueueStatus(store, { deliveryId: 'D1', status: 'DELIVERED', newId: id })
    expect(c.sequenceNumber).toBe(3)
  })
})

describe('toPushRequest', () => {
  it('sérialise la charge en JSON et remplace les fichiers locaux par leurs identifiants Core', async () => {
    const store = createMemoryStore()
    const proof: LocalProof = { kind: 'DELIVERY_PHOTO', blobId: 'b1', capturedAtMs: 1700000000000, note: 'porte' }
    const op = await enqueueStatus(store, { deliveryId: 'D1', status: 'DELIVERED', confirmationCode: '654321', proofs: [proof], newId: id })
    const body = toPushRequest([op], new Map([['b1', 'file-9']]))
    expect(body.operations).toHaveLength(1)
    const sent = body.operations[0]
    expect(sent).toMatchObject({ id: op.id, type: 'DELIVERY_CONFIRMATION', aggregateType: 'DELIVERY', aggregateId: 'D1', sequenceNumber: 1 })
    expect(typeof sent.payload).toBe('string')
    expect(JSON.parse(sent.payload)).toMatchObject({
      status: 'DELIVERED', confirmationCode: '654321',
      proofs: [{ kind: 'DELIVERY_PHOTO', fileId: 'file-9', note: 'porte', capturedAt: 1700000000000 }],
    })
    // le blob local ne fuit jamais dans la requête
    expect(sent.payload).not.toContain('blobId')
  })
})

describe('flushQueue', () => {
  const okPush = (over: Partial<Awaited<ReturnType<FlushDeps['push']>>> = {}) =>
    async (body: any) => ({ operationsSubmitted: body.operations.length, operationsApplied: body.operations.length, conflictsDetected: 0, discarded: 0, ...over })

  it('file vide → rien à faire', async () => {
    expect(await flushQueue({ store: createMemoryStore(), uploadBlob: async () => 'x', push: okPush() })).toEqual({ status: 'idle' })
  })

  it("envoie dans l'ordre, téléverse les fichiers d'abord, puis vide la file et les fichiers", async () => {
    const store = createMemoryStore()
    await store.putBlob('b1', new Blob(['photo']))
    const order: string[] = []
    await enqueueStatus(store, { deliveryId: 'D1', status: 'PICKED_UP', confirmationCode: '123456', newId: id })
    await enqueueStatus(store, { deliveryId: 'D1', status: 'DELIVERED', confirmationCode: '654321', newId: id,
      proofs: [{ kind: 'DELIVERY_PHOTO', blobId: 'b1', capturedAtMs: 1 }] })

    const r = await flushQueue({
      store,
      uploadBlob: async () => { order.push('upload'); return 'file-1' },
      push: async (body) => { order.push('push'); expect(body.operations.map((o) => o.sequenceNumber)).toEqual([1, 2]); return okPush()(body) },
    })
    expect(order).toEqual(['upload', 'push'])
    expect(r).toEqual({ status: 'synced', sent: 2, applied: 2, refused: 0, conflicts: 0, lostProofs: 0 })
    expect(await pending(store)).toEqual([])
    expect(await store.getBlob('b1')).toBeUndefined()
  })

  it('panne réseau : rien n\'est perdu, la file reste intacte et sans échec compté', async () => {
    const store = createMemoryStore()
    await enqueueStatus(store, { deliveryId: 'D1', status: 'PICKED_UP', newId: id })
    const r = await flushQueue({ store, uploadBlob: async () => 'x', push: async () => { throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }) } })
    expect(r).toEqual({ status: 'offline', remaining: 1 })
    const [op] = await pending(store)
    expect(op.attempts).toBe(0)
  })

  it("un téléversement coupé en route ne renvoie pas deux fois les fichiers déjà partis", async () => {
    const store = createMemoryStore()
    await store.putBlob('b1', new Blob(['1']))
    await store.putBlob('b2', new Blob(['2']))
    await enqueueStatus(store, { deliveryId: 'D1', status: 'DELIVERED', newId: id, proofs: [
      { kind: 'DELIVERY_PHOTO', blobId: 'b1', capturedAtMs: 1 }, { kind: 'SIGNATURE', blobId: 'b2', capturedAtMs: 2 }] })
    const cache = new Map<string, string>()
    const uploads: string[] = []
    let fail = true
    const deps: FlushDeps = {
      store,
      uploadBlob: async (_b, p) => {
        if (p.blobId === 'b2' && fail) throw new Error('Network Error')
        uploads.push(p.blobId); return `file-${p.blobId}`
      },
      push: okPush(),
    }
    expect((await flushQueue(deps, cache)).status).toBe('offline')
    fail = false
    expect((await flushQueue(deps, cache)).status).toBe('synced')
    expect(uploads).toEqual(['b1', 'b2'])
  })

  it('refus de toute la requête : l\'échec est compté jusqu\'au blocage, sans boucle infinie', async () => {
    const store = createMemoryStore()
    await enqueueStatus(store, { deliveryId: 'D1', status: 'PICKED_UP', newId: id })
    const deps: FlushDeps = {
      store, uploadBlob: async () => 'x',
      push: async () => { throw Object.assign(new Error('403'), { response: { status: 403, data: { message: 'X-User-Id does not match' } } }) },
    }
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      const r = await flushQueue(deps)
      expect(r).toMatchObject({ status: 'rejected', error: 'X-User-Id does not match' })
    }
    const [op] = await pending(store)
    expect(isStuck(op)).toBe(true)
    expect(op.lastError).toContain('X-User-Id')
    expect(await flushQueue(deps)).toEqual({ status: 'idle' }) // plus renvoyée
  })

  it("un fichier local perdu n'empêche pas le statut de partir : la preuve est retirée et signalée", async () => {
    const store = createMemoryStore()
    await store.putBlob('ok', new Blob(['1']))
    await enqueueStatus(store, { deliveryId: 'D1', status: 'DELIVERED', newId: id, proofs: [
      { kind: 'SIGNATURE', blobId: 'absent', capturedAtMs: 1 }, { kind: 'DELIVERY_PHOTO', blobId: 'ok', capturedAtMs: 2 }] })
    let sent: any
    const r = await flushQueue({ store, uploadBlob: async () => 'file-ok', push: async (body) => { sent = body; return okPush()(body) } })
    expect(r).toEqual({ status: 'synced', sent: 1, applied: 1, refused: 0, conflicts: 0, lostProofs: 1 })
    expect(JSON.parse(sent.operations[0].payload).proofs).toEqual([
      expect.objectContaining({ kind: 'DELIVERY_PHOTO', fileId: 'file-ok' })])
    expect(summaryMessage(r as any).description).toContain('1 preuve(s) perdue(s)')
  })

  it('remonte les refus du Core pour que l\'utilisateur les voie', async () => {
    const store = createMemoryStore()
    await enqueueStatus(store, { deliveryId: 'D1', status: 'PICKED_UP', newId: id })
    await enqueueStatus(store, { deliveryId: 'D1', status: 'IN_TRANSIT', newId: id })
    const r = await flushQueue({ store, uploadBlob: async () => 'x', push: okPush({ operationsApplied: 1, discarded: 1 }) })
    expect(r).toEqual({ status: 'synced', sent: 2, applied: 1, refused: 1, conflicts: 0, lostProofs: 0 })
    const msg = summaryMessage(r as any)
    expect(msg.variant).toBe('destructive')
    expect(msg.description).toContain('1 refusée')
    expect(summaryMessage({ status: 'synced', sent: 1, applied: 1, refused: 0, conflicts: 0, lostProofs: 0 }).variant).toBeUndefined()
  })
})

describe('divers', () => {
  it('distingue une panne de transport d\'un refus du serveur', () => {
    expect(isTransportError(new Error('Network Error'))).toBe(true)
    expect(isTransportError({ response: { status: 503 } })).toBe(true)
    expect(isTransportError({ response: { status: 429 } })).toBe(true)
    expect(isTransportError({ response: { status: 400 } })).toBe(false)
    expect(isTransportError({ response: { status: 403 } })).toBe(false)
    expect(isTransportError({ response: { status: 409 } })).toBe(false)
    expect(isTransportError(null)).toBe(false)
  })

  it('libellé de la bannière', () => {
    expect(pendingLabel(0)).toBe('')
    expect(pendingLabel(1)).toBe("1 action en attente d'envoi")
    expect(pendingLabel(3)).toBe("3 actions en attente d'envoi")
  })
})

describe('étapes du cycle du Core en file hors ligne', () => {
  it('dépôt en relais : HUB_DEPOSIT avec le relais, tentative ratée : motif en code CLIENT_*', async () => {
    const store = createMemoryStore()
    const hub = await enqueueStatus(store, { deliveryId: 'D1', status: 'AT_RELAY_HUB', relayPointId: 'R1', newId: id, now: 1 })
    const out = await enqueueStatus(store, { deliveryId: 'D1', status: 'OUT_FOR_DELIVERY', newId: id, now: 2 })
    const fail = await enqueueStatus(store, { deliveryId: 'D1', status: 'DELIVERY_ATTEMPT_FAILED', reason: 'CLIENT_ABSENT_AT_DELIVERY', newId: id, now: 3 })
    expect([hub, out, fail].map((o) => o.type)).toEqual(['HUB_DEPOSIT', 'MISSION_STATUS_UPDATE', 'MISSION_STATUS_UPDATE'])
    expect(hub.payload).toMatchObject({ status: 'AT_RELAY_HUB', relayPointId: 'R1' })
    expect(fail.payload).toMatchObject({ status: 'DELIVERY_ATTEMPT_FAILED', reason: 'CLIENT_ABSENT_AT_DELIVERY' })
  })
})

describe('scrubCodes : un code de remise ne reste pas sur l’appareil sans raison', () => {
  it('efface le code des opérations abandonnées ou plus vieilles que 72 h, garde le reste', async () => {
    const store = createMemoryStore()
    const now = 10 * PROOF_TTL_MS
    const fresh = await enqueueStatus(store, { deliveryId: 'D1', status: 'PICKED_UP', confirmationCode: '111111', newId: id, now: now - 1000 })
    const old = await enqueueStatus(store, { deliveryId: 'D1', status: 'DELIVERED', confirmationCode: '222222', newId: id, now: now - PROOF_TTL_MS - 1 })
    const stuck = await enqueueStatus(store, { deliveryId: 'D2', status: 'DELIVERED', confirmationCode: '333333', newId: id, now: now - 1000 })
    await store.put({ ...stuck, attempts: MAX_ATTEMPTS })
    const noCode = await enqueueStatus(store, { deliveryId: 'D1', status: 'IN_TRANSIT', newId: id, now: now - PROOF_TTL_MS - 5 })

    expect(await scrubCodes(store, now)).toBe(2)
    const all = await store.all()
    const byId = (i: string) => all.find((o) => o.id === i)!
    expect(byId(fresh.id).payload.confirmationCode).toBe('111111')
    expect(byId(old.id).payload.confirmationCode).toBeUndefined()
    expect(byId(stuck.id).payload.confirmationCode).toBeUndefined()
    expect(byId(old.id).payload.status).toBe('DELIVERED')
    expect(byId(noCode.id).lastError).toBeUndefined()
    expect(await scrubCodes(store, now)).toBe(0) // répétable
  })
})
