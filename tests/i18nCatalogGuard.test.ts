import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '..')
const load = (lang: string) => JSON.parse(fs.readFileSync(path.join(ROOT, 'locales', `${lang}.json`), 'utf8')) as Record<string, Record<string, string>>
const fr = load('fr')
const en = load('en')

const flat = (b: Record<string, Record<string, string>>) =>
  Object.fromEntries(Object.entries(b).flatMap(([ns, m]) => Object.entries(m).map(([k, v]) => [`${ns}:${k}`, v])))
const params = (s: string) => [...s.matchAll(/\{\{\s*([A-Za-z0-9_]+)/g)].map((m) => m[1]).sort()

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return ['node_modules', '.next', 'tests', 'locales'].includes(e.name) ? [] : sourceFiles(p)
    return /\.(tsx?|jsx?)$/.test(e.name) ? [p] : []
  })
}

describe('message catalog guard', () => {
  it('French and English have exactly the same keys', () => {
    const f = Object.keys(flat(fr)).sort()
    const e = Object.keys(flat(en)).sort()
    expect(f.filter((k) => !e.includes(k)), 'keys missing in English').toEqual([])
    expect(e.filter((k) => !f.includes(k)), 'keys missing in French').toEqual([])
  })

  it('every translation keeps the same {{parameters}} as the French text', () => {
    const f = flat(fr)
    const e = flat(en)
    const wrong = Object.keys(f).filter((k) => e[k] !== undefined && params(f[k]).join() !== params(e[k]).join())
    expect(wrong).toEqual([])
  })

  it('no translation is empty', () => {
    expect(Object.entries({ ...flat(fr), ...flat(en) }).filter(([, v]) => !v.trim()).map(([k]) => k)).toEqual([])
  })

  it('every key used in the code exists in both languages', () => {
    const known = new Set(Object.keys(flat(fr)))
    const bare = new Set(Object.entries(fr).flatMap(([, m]) => Object.keys(m)))
    const used: Array<[string, string]> = []
    for (const dir of ['app', 'components', 'context', 'hooks', 'lib', 'services']) {
      for (const file of sourceFiles(path.join(ROOT, dir))) {
        const src = fs.readFileSync(file, 'utf8')
        for (const m of src.matchAll(/\b(?:t|tr|translate)\(\s*'([A-Za-z0-9_.:-]+)'/g)) used.push([path.relative(ROOT, file), m[1]])
      }
    }
    const unknown = used.filter(([, k]) => (k.includes(':') ? !known.has(k) : !bare.has(k)))
    expect(unknown.map(([f, k]) => `${f}: ${k}`)).toEqual([])
    expect(used.length).toBeGreaterThan(500)
  })
})
