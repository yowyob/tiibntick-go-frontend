import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import fr from '@/locales/fr.json'
import en from '@/locales/en.json'
import {
  DELIVERY_CODE_STATES,
  INCOMING_STATES,
  deliveryCodeKey,
  incomingStateKey,
  incomingTitle,
  incomingTone,
  isIncomingClosed,
  mergeIncoming,
  normalizeIncomingPage,
  normalizeIncomingParcel,
} from '@/lib/incomingParcels'

const row = (over: Record<string, unknown> = {}) => ({
  deliveryId: 'D1', needId: 'N1', state: 'AT_RELAY', title: 'Livres', trackingCode: 'TNT-1',
  arrival: { type: 'RELAY_POINT', relayPointId: 'rp-1', label: 'Chez Awa' },
  expectedAt: '2026-12-30T10:00:00Z', ownerName: 'Awa Mballa', deliveryCode: 'TO_EXPECT', ...over,
})

describe('colis à recevoir : lecture de la réponse du Core', () => {
  it('lit une ligne complète', () => {
    expect(normalizeIncomingParcel(row())).toEqual({
      deliveryId: 'D1', needId: 'N1', state: 'AT_RELAY', title: 'Livres', trackingCode: 'TNT-1',
      arrival: { type: 'RELAY_POINT', label: 'Chez Awa' }, expectedAt: '2026-12-30T10:00:00Z', ownerName: 'Awa Mballa', deliveryCode: 'TO_EXPECT',
    })
  })

  it('une ligne sans identifiant de livraison est écartée (elle ne s’ouvrirait pas)', () => {
    expect(normalizeIncomingParcel(row({ deliveryId: '' }))).toBeNull()
    expect(normalizeIncomingParcel(null)).toBeNull()
    expect(normalizeIncomingPage({ items: [row(), row({ deliveryId: null }), 'x'], page: 0, size: 20, hasMore: false }, { page: 0, size: 20 }).items).toHaveLength(1)
  })

  it('champs facultatifs absents : null, jamais une valeur inventée', () => {
    const p = normalizeIncomingParcel({ deliveryId: 'D2', state: 'PREPARING', arrival: null, expectedAt: null, ownerName: null, trackingCode: null })!
    expect(p).toMatchObject({ arrival: null, expectedAt: null, ownerName: null, trackingCode: null, title: '', deliveryCode: null, needId: null })
  })

  it('une étape ou un type d’arrivée inconnus ne cassent rien et ne sont pas devinés', () => {
    const p = normalizeIncomingParcel(row({ state: 'TELEPORTED', arrival: { type: 'MOON', label: 'x' }, deliveryCode: 'MAYBE' }))!
    expect(p.state).toBeNull()
    expect(p.arrival).toBeNull()
    expect(p.deliveryCode).toBeNull()
    expect(incomingStateKey(p.state)).toBe('incoming.state.unknown')
  })

  it('une date prévue illisible est ignorée (pas de « Invalid Date » à l’écran)', () => {
    expect(normalizeIncomingParcel(row({ expectedAt: 'bientôt' }))!.expectedAt).toBeNull()
  })

  it('le code de livraison n’est jamais repris : même si un code arrivait à sa place, il ne reste rien', () => {
    const p = normalizeIncomingParcel(row({ deliveryCode: '482915', code: '482915', pickupCode: '111111' }))!
    expect(p.deliveryCode).toBeNull()
    expect(JSON.stringify(p)).not.toMatch(/\d{6}/)
  })

  it('page : hasMore suit le Core (une page courte n’est pas la dernière), repli sur la page demandée', () => {
    const p = normalizeIncomingPage({ items: [row()], hasMore: true }, { page: 3, size: 20 })
    expect(p).toMatchObject({ page: 3, size: 20, hasMore: true })
    expect(normalizeIncomingPage({ items: [] }, { page: 0, size: 20 }).hasMore).toBe(false)
    expect(normalizeIncomingPage(undefined, { page: 0, size: 20 })).toEqual({ items: [], page: 0, size: 20, hasMore: false })
    expect(normalizeIncomingPage({ data: { items: [row()], page: 1, size: 5, hasMore: false } }, { page: 0, size: 20 })).toMatchObject({ page: 1, size: 5 })
  })
})

describe('colis à recevoir : fusion des pages', () => {
  const p = (id: string, title = id) => normalizeIncomingParcel(row({ deliveryId: id, title }))!
  it('ajoute la page suivante à la suite, dans l’ordre du Core', () => {
    expect(mergeIncoming([p('a'), p('b')], [p('c')]).map((x) => x.deliveryId)).toEqual(['a', 'b', 'c'])
  })
  it('un colis décalé d’une page par un nouvel arrivage ne s’affiche pas deux fois (la ligne récente remplace l’ancienne)', () => {
    const out = mergeIncoming([p('a'), p('b', 'ancien')], [p('b', 'récent'), p('c')])
    expect(out.map((x) => x.deliveryId)).toEqual(['a', 'b', 'c'])
    expect(out[1].title).toBe('récent')
  })
})

describe('colis à recevoir : affichage', () => {
  it('chaque étape et chaque état du code ont un texte en français ET en anglais', () => {
    const find = (bundle: any, key: string) => Object.values(bundle as Record<string, Record<string, string>>).map((ns) => ns?.[key]).find(Boolean)
    const keys = [...INCOMING_STATES.map(incomingStateKey), incomingStateKey(null), ...DELIVERY_CODE_STATES.map(deliveryCodeKey)]
    for (const k of keys) {
      expect(find(fr, k), `fr ${k}`).toBeTruthy()
      expect(find(en, k), `en ${k}`).toBeTruthy()
    }
  })
  it('tons : l’échec et l’annulation en rouge, la remise en vert, l’inconnu neutre', () => {
    expect(incomingTone('DELIVERED')).toBe('ok')
    expect(incomingTone('FAILED')).toBe('bad')
    expect(incomingTone('CANCELLED')).toBe('bad')
    expect(incomingTone(null)).toBe('neutral')
  })
  it('remis, échoué et annulé sont terminés ; les autres sont en cours', () => {
    expect(INCOMING_STATES.filter((s) => isIncomingClosed({ state: s }))).toEqual(['DELIVERED', 'FAILED', 'CANCELLED'])
  })
  it('un colis sans titre est nommé par son code de suivi, sinon par le texte de repli', () => {
    expect(incomingTitle({ title: '', trackingCode: 'TNT-9' }, 'Sans titre')).toBe('TNT-9')
    expect(incomingTitle({ title: '', trackingCode: null }, 'Sans titre')).toBe('Sans titre')
    expect(incomingTitle({ title: 'Livres', trackingCode: 'TNT-9' }, 'Sans titre')).toBe('Livres')
  })
})

describe('colis à recevoir : menu et contrat', () => {
  it('l’entrée « Colis à recevoir » existe dans le menu client ET dans le menu livreur (visible dès la connexion)', () => {
    for (const file of ['app/user/page.tsx', 'app/freelancer/page.tsx']) {
      const src = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8')
      expect(src, file).toMatch(/id: 'a-recevoir', label: tr?\('incoming\.nav'\)/)
      expect(src, file).toContain('<IncomingParcels />')
    }
  })
})
