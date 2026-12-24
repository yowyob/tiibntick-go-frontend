import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import fr from '@/locales/fr.json'
import en from '@/locales/en.json'

/** Menu latéral : chaque entrée ouvre un vrai contenu, et chaque libellé existe dans les deux langues. */
const pages = ['app/freelancer/page.tsx', 'app/user/page.tsx']

describe.each(pages)('menu latéral de %s', (file) => {
  const source = readFileSync(path.resolve(__dirname, '..', file), 'utf8')
  const entries = [...source.matchAll(/\{ id: '([a-z_-]+)', label: tr?\('([^']+)'\)/g)].map((m) => ({ id: m[1], key: m[2] }))
  const panes = new Set([...source.matchAll(/activeTab === '([a-z_-]+)'/g)].map((m) => m[1]))

  it('a des entrées', () => expect(entries.length).toBeGreaterThanOrEqual(8))
  it('chaque entrée a son contenu', () => expect(entries.filter((e) => !panes.has(e.id)).map((e) => e.id)).toEqual([]))
  it('chaque contenu a son entrée', () => expect([...panes].filter((p) => !entries.some((e) => e.id === p))).toEqual([]))
  it('les onglets sont gardés dans l\'adresse (?tab=)', () => {
    expect(source).toContain('useUrlTab([')
    for (const e of entries) expect(source).toContain(`'${e.id}'`)
  })
  it('chaque libellé existe en français et en anglais', () => {
    // Les paquets de langue sont rangés par espace de noms (common, go…) ; les clés y sont plates.
    const get = (bundle: any, key: string) => Object.values(bundle as Record<string, Record<string, string>>).map((ns) => ns?.[key]).find(Boolean)
    for (const e of entries) {
      expect(get(fr, e.key), `fr ${e.key}`).toBeTruthy()
      expect(get(en, e.key), `en ${e.key}`).toBeTruthy()
    }
  })
})

describe('menu du compte (photo en haut à droite)', () => {
  const menu = readFileSync(path.resolve(__dirname, '..', 'components/shell/ProfileMenu.tsx'), 'utf8')
  const keys = [...menu.matchAll(/'(shell\.[a-z_]+)'/g)].map((m) => m[1])
  const find = (bundle: any, key: string) => Object.values(bundle as Record<string, Record<string, string>>).map((ns) => ns?.[key]).find(Boolean)
  it('utilise des libellés qui existent en français et en anglais', () => {
    expect(keys.length).toBeGreaterThanOrEqual(8)
    for (const k of new Set(keys)) {
      expect(find(fr, k), `fr ${k}`).toBeTruthy()
      expect(find(en, k), `en ${k}`).toBeTruthy()
    }
  })
  it('offre profil, paramètres, thème, langue, changement de compte et déconnexion', () => {
    for (const k of ['shell.my_profile', 'shell.settings', 'shell.theme', 'shell.language', 'shell.switch_account', 'shell.logout']) expect(keys).toContain(k)
  })
})

describe('suivi sur la carte Link', () => {
  it('ouvre Link sur le colis, avec le code encodé', async () => {
    const { trackOnMapUrl, linkBaseUrl } = await import('@/lib/linkUrl')
    expect(trackOnMapUrl('TNT-8F3K2A')).toBe(`${linkBaseUrl()}/?track=TNT-8F3K2A`)
    expect(trackOnMapUrl('a b/c')).toContain('?track=a%20b%2Fc')
  })
  it('chaque code de suivi affiché porte le bouton', () => {
    for (const f of ['components/client/ClientDeliveries.tsx', 'components/freelancer/DriverDeliveries.tsx', 'components/freelancer/DriverHistory.tsx', 'components/send/SuccessScreen.tsx']) {
      expect(readFileSync(path.resolve(__dirname, '..', f), 'utf8'), f).toContain('<TrackLink code=')
    }
  })
  it('le libellé existe en français et en anglais', () => {
    const find = (bundle: any, key: string) => Object.values(bundle as Record<string, Record<string, string>>).map((ns) => ns?.[key]).find(Boolean)
    for (const k of ['ui.track.on_map', 'ui.track.new_tab']) { expect(find(fr, k), k).toBeTruthy(); expect(find(en, k), k).toBeTruthy() }
  })
})

describe('covoiturage de colis (lien vers Link)', () => {
  it('pointe vers la page de covoiturage de Link, affichée dans les missions du livreur', async () => {
    const { poolingUrl, linkBaseUrl } = await import('@/lib/linkUrl')
    expect(poolingUrl()).toBe(`${linkBaseUrl()}/pooling`)
    expect(readFileSync(path.resolve(__dirname, '..', 'components/freelancer/DriverDeliveries.tsx'), 'utf8')).toContain('<PoolingLink />')
    const find = (bundle: any, key: string) => Object.values(bundle as Record<string, Record<string, string>>).map((ns) => ns?.[key]).find(Boolean)
    for (const k of ['ui.pooling.title', 'ui.pooling.text']) { expect(find(fr, k), k).toBeTruthy(); expect(find(en, k), k).toBeTruthy() }
  })
})
