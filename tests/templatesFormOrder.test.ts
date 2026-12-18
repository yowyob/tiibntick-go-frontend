import { describe, it, expect } from 'vitest'
import { formOrders } from '@/components/billing/TemplatesPanel'

describe('formOrders : place du formulaire de configuration', () => {
  it('2 colonnes : le formulaire passe sous la rangée de la carte cliquée', () => {
    // cartes 0..5 → ordres 0,2,4,6,8,10 ; cliquer la carte 2 (rangée 2-3) → formulaire après la carte 3 (ordre 7)
    expect(formOrders(2, 6).wide).toBe(7)
    expect(formOrders(3, 6).wide).toBe(7)
    expect(formOrders(0, 6).wide).toBe(3)
    expect(formOrders(1, 6).wide).toBe(3)
  })
  it('dernière rangée incomplète : le formulaire reste après la dernière carte', () => {
    expect(formOrders(4, 5).wide).toBe(9) // carte 4 seule dans sa rangée
  })
  it('1 colonne : le formulaire suit directement la carte cliquée', () => {
    expect(formOrders(3, 6).narrow).toBe(7)
    expect(formOrders(0, 6).narrow).toBe(1)
  })
})
