import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Contrat d'API du Core : chaque appel `apiClient.<méthode>('/api/…')` du frontend doit exister (chemin ET méthode) dans
 * la spécification OpenAPI du Core (instantané `tests/fixtures/core-routes.json`, tiré de /v3/api-docs).
 * Pour rafraîchir : voir `scripts/refresh-core-contract.mjs`.
 */
const fixture: { paths: Record<string, string[]>; unreleased?: { paths: Record<string, string[]> } } = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'fixtures/core-routes.json'), 'utf8'),
)
// Routes déjà écrites dans la branche du Core mais pas encore déployées (section retirée au prochain rafraîchissement).
const spec = { paths: { ...fixture.paths, ...(fixture.unreleased?.paths ?? {}) } }

const ROOT = path.join(__dirname, '..')
const DIRS = ['services', 'components', 'app', 'lib', 'hooks', 'context']

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p)
  }
  return out
}

const segs = (p: string) => p.replace(/\/+$/, '').split('/').filter(Boolean)
const isParam = (s: string) => /^\{.*\}$/.test(s)

/** Un segment « {} » de l'appel (variable ou suffixe dynamique) correspond à n'importe quel segment du contrat. */
function matches(callPath: string, specPath: string): boolean {
  const a = segs(callPath)
  const b = segs(specPath)
  if (a.length !== b.length) return false
  return a.every((s, i) => s === b[i] || isParam(s) || isParam(b[i]))
}

type Call = { file: string; method: string; url: string }

function collect(): Call[] {
  const calls: Call[] = []
  const re = /(?:apiClient|api|axios|coreApi)\.(get|post|put|patch|delete)(?:<[^>]*>)?\(\s*(`[^`]*`|'[^']*'|"[^"]*")/g
  for (const dir of DIRS) {
    for (const file of walk(path.join(ROOT, dir))) {
      const src = fs.readFileSync(file, 'utf8')
      const consts: Record<string, string> = {}
      for (const m of src.matchAll(/const\s+(\w+)\s*=\s*['`"](\/api\/[^'`"]*)['`"]/g)) consts[m[1]] = m[2]
      for (const m of src.matchAll(re)) {
        let url = m[2].slice(1, -1)
        url = url.replace(/\$\{(\w+)\}/g, (_, n) => consts[n] ?? '${' + n + '}')
        if (!url.startsWith('/api')) continue
        url = url.replace(/\$\{[^}]*\}/g, '{}').split('?')[0]
        calls.push({ file: path.relative(ROOT, file), method: m[1].toUpperCase(), url })
      }
    }
  }
  return calls
}

describe('contrat d\'API du Core', () => {
  const calls = collect()

  it('analyse un nombre significatif d\'appels (garde-fou contre une extraction cassée)', () => {
    expect(calls.length).toBeGreaterThan(100)
  })

  it('chaque appel du frontend existe dans la spécification du Core (chemin + méthode)', () => {
    const unknown: string[] = []
    const wrongMethod: string[] = []
    for (const c of calls) {
      const hits = Object.entries(spec.paths).filter(([p]) => matches(c.url, p))
      if (hits.length === 0) unknown.push(`${c.method} ${c.url}  (${c.file})`)
      else if (!hits.some(([, methods]) => methods.includes(c.method)))
        wrongMethod.push(`${c.method} ${c.url} → le Core n'accepte que ${hits.flatMap(([, m]) => m).join('/')}  (${c.file})`)
    }
    expect({ unknown, wrongMethod }).toEqual({ unknown: [], wrongMethod: [] })
  })
})
