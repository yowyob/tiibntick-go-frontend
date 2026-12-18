import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CopyCode } from '@/components/ui/copy-code'
import { copyText } from '@/lib/client/clipboard'
import { begin, end, snapshot, track } from '@/lib/client/activity'
import { I18nProvider } from '@/context/I18nContext'
import fr from '@/locales/fr.json'
import en from '@/locales/en.json'

const render = (props: Parameters<typeof CopyCode>[0], lang: 'fr' | 'en' = 'fr') =>
  renderToStaticMarkup(createElement(I18nProvider, { initialLanguage: lang, initialBundle: (lang === 'fr' ? fr : en) as any } as any, createElement(CopyCode, props)))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('CopyCode', () => {
  it('montre le code ET dit en clair que le clic le copie (visible sans survol)', () => {
    const h = render({ value: 'TNT-4821', what: 'le code de suivi' })
    expect(h).toContain('TNT-4821')
    expect(h).toContain('>Copier<')
    expect(h).toContain('title="Cliquer pour copier"')
    expect(h).toContain('aria-label="Copier le code de suivi : TNT-4821"')
    expect(h).toContain('data-copy-state="idle"')
    expect(h).toContain('<button')
  })
  it("parle anglais avec la langue de l'interface", () => {
    const h = render({ value: 'TNT-4821', what: 'the tracking code' }, 'en')
    expect(h).toContain('>Copy<')
    expect(h).toContain('Click to copy')
  })
  it('affiche le libellé quand il y en a un', () => {
    expect(render({ value: 'X1', label: 'Code de suivi', size: 'lg' })).toContain('Code de suivi')
  })
})

describe('copyText', () => {
  it("utilise l'API moderne quand elle existe", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    expect(await copyText('TNT-1')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('TNT-1')
  })
  it("retombe sur la copie par sélection si l'API refuse (permission, http)", async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
    const area: any = { setAttribute() {}, style: {}, select: vi.fn(), setSelectionRange: vi.fn(), value: '' }
    const doc = { createElement: vi.fn(() => area), body: { appendChild: vi.fn(), removeChild: vi.fn() }, execCommand: vi.fn(() => true) }
    vi.stubGlobal('document', doc)
    expect(await copyText('TNT-2')).toBe(true)
    expect(doc.execCommand).toHaveBeenCalledWith('copy')
    expect(area.value).toBe('TNT-2')
    expect(doc.body.removeChild).toHaveBeenCalled()
  })
  it("dit la vérité quand rien ne marche (jamais de faux « copié »)", async () => {
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('document', { createElement: () => ({ setAttribute() {}, style: {}, select() {}, setSelectionRange() {} }), body: { appendChild() {}, removeChild() {} }, execCommand: () => false })
    expect(await copyText('TNT-3')).toBe(false)
    vi.stubGlobal('document', undefined)
    expect(await copyText('TNT-3')).toBe(false)
  })
})

describe("registre d'activité (animation d'attente longue)", () => {
  it('suit début et fin, ignore une fin inconnue', () => {
    const n = snapshot().length
    const id = begin(true)
    expect(snapshot()).toHaveLength(n + 1)
    expect(snapshot().at(-1)).toMatchObject({ id, write: true })
    end(id)
    end(id)
    end(undefined)
    expect(snapshot()).toHaveLength(n)
  })
  it('track libère la requête même en cas d\'échec', async () => {
    const n = snapshot().length
    await expect(track(async () => { throw new Error('boom') })).rejects.toThrow('boom')
    expect(snapshot()).toHaveLength(n)
  })
})
