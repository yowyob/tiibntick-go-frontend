import { beforeEach, describe, expect, it } from 'vitest'
import { pickContext, recallProfileContext, rememberProfileContext } from '@/lib/lastContext'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  ;(globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  }
})

const mine = { contextId: 'ctx-own', kind: 'PERSONAL', tenantId: 't-own' }
const shared = { contextId: 'ctx-shared', kind: 'SHARED_SPACE', tenantId: 't-shared' }

describe('lastContext', () => {
  it("se souvient de l'espace par e-mail, sans tenir compte de la casse", () => {
    rememberProfileContext('Awa@Mail.com', mine)
    expect(recallProfileContext('awa@mail.com')).toEqual(mine)
    expect(recallProfileContext('autre@mail.com')).toBeNull()
  })

  it("repropose l'espace où le profil a été trouvé, avant l'espace partagé", () => {
    expect(pickContext([shared, mine], { contextId: 'ctx-own' })?.contextId).toBe('ctx-own')
  })

  it("retombe sur l'espace partagé, puis le premier, quand rien n'est mémorisé ou que l'espace a disparu", () => {
    expect(pickContext([mine, shared], null)?.contextId).toBe('ctx-shared')
    expect(pickContext([mine, shared], { contextId: 'gone' })?.contextId).toBe('ctx-shared')
    expect(pickContext([mine], null)?.contextId).toBe('ctx-own')
  })

  it("retrouve l'espace par son tenant si l'identifiant de contexte a changé", () => {
    expect(pickContext([shared, { ...mine, contextId: 'ctx-new' }], { contextId: 'old', tenantId: 't-own' })?.contextId).toBe('ctx-new')
  })

  it('ne casse pas quand le stockage est bloqué', () => {
    ;(globalThis as any).localStorage = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(() => rememberProfileContext('a@b.c', mine)).not.toThrow()
    expect(recallProfileContext('a@b.c')).toBeNull()
  })
})
