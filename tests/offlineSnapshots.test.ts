import { describe, expect, it } from 'vitest'
import { createMemorySnapshotStore, loadSnapshot, readThrough, MAX_AGE_MS, purgeSnapshots, saveSnapshot } from '@/lib/offlineSnapshots'

describe('copies locales des lectures (Go)', () => {
  it('relit ce qui a été gardé, séparément pour chaque personne', async () => {
    const store = createMemorySnapshotStore()
    await saveSnapshot('u1', 'deliveries', [{ id: 'D1' }], store, 1000)
    await saveSnapshot('u2', 'deliveries', [{ id: 'D2' }], store, 1000)
    expect((await loadSnapshot('u1', 'deliveries', store, 2000))?.data).toEqual([{ id: 'D1' }])
    expect((await loadSnapshot('u2', 'deliveries', store, 2000))?.data).toEqual([{ id: 'D2' }])
    expect(await loadSnapshot('u3', 'deliveries', store, 2000)).toBeNull()
  })
  it('refuse et efface une copie de plus de 7 jours', async () => {
    const store = createMemorySnapshotStore()
    await saveSnapshot('u1', 'deliveries', ['x'], store, 0)
    expect(await loadSnapshot('u1', 'deliveries', store, MAX_AGE_MS)).not.toBeNull()
    expect(await loadSnapshot('u1', 'deliveries', store, MAX_AGE_MS + 1)).toBeNull()
    expect(await store.all()).toHaveLength(0)
  })
  it('purge les copies de la personne qui se déconnecte sans toucher aux autres', async () => {
    const store = createMemorySnapshotStore()
    await saveSnapshot('u1', 'a', 1, store)
    await saveSnapshot('u1', 'b', 2, store)
    await saveSnapshot('u2', 'a', 3, store)
    await purgeSnapshots('u1', store)
    expect((await store.all()).map((r) => r.userId)).toEqual(['u2'])
    await purgeSnapshots(undefined, store)
    expect(await store.all()).toHaveLength(0)
  })
  it("ne fait rien sans identifiant et ne casse pas si le stockage échoue", async () => {
    const broken = { get: async () => { throw new Error('x') }, put: async () => { throw new Error('x') }, remove: async () => {}, all: async () => { throw new Error('x') } }
    await expect(saveSnapshot('u1', 'a', 1, broken)).resolves.toBeUndefined()
    expect(await loadSnapshot('u1', 'a', broken)).toBeNull()
    await expect(purgeSnapshots('u1', broken)).resolves.toBeUndefined()
    expect(await loadSnapshot(undefined, 'a', createMemorySnapshotStore())).toBeNull()
  })
})

describe('readThrough', () => {
  const net = (e: unknown) => (e as { offline?: boolean }).offline === true
  const flush = () => new Promise((r) => setTimeout(r, 0))

  it('rend la lecture du réseau et en garde une copie', async () => {
    const store = createMemorySnapshotStore()
    const r = await readThrough('u1', 'd', async () => ['A'], net, store)
    expect(r).toEqual({ data: ['A'], savedAt: null })
    await flush()
    expect((await loadSnapshot('u1', 'd', store))?.data).toEqual(['A'])
  })
  it('sans réseau, rend la dernière copie datée', async () => {
    const store = createMemorySnapshotStore()
    await saveSnapshot('u1', 'd', ['OLD'], store, Date.now() - 1000)
    const r = await readThrough('u1', 'd', async () => { throw { offline: true } }, net, store)
    expect(r.data).toEqual(['OLD'])
    expect(r.savedAt).toBeLessThan(Date.now())
  })
  it('sans réseau et sans copie, relance l’erreur', async () => {
    await expect(readThrough('u1', 'd', async () => { throw { offline: true } }, net, createMemorySnapshotStore())).rejects.toEqual({ offline: true })
  })
  it('un refus du serveur n’est jamais masqué par la copie', async () => {
    const store = createMemorySnapshotStore()
    await saveSnapshot('u1', 'd', ['OLD'], store)
    await expect(readThrough('u1', 'd', async () => { throw { status: 403 } }, net, store)).rejects.toEqual({ status: 403 })
  })
})
