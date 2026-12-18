import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Radix warns "Missing `Description` or `aria-describedby={undefined}` for {DialogContent}" at runtime when a
 * dialog has no description. Every file that renders a DialogContent must also render a DialogDescription
 * (or set aria-describedby explicitly).
 */
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (['node_modules', '.next', 'tests', 'ui'].includes(name)) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (p.endsWith('.tsx')) out.push(p)
  }
  return out
}

describe('dialog accessibility', () => {
  it('every <DialogContent> comes with a description', () => {
    const offenders = [...walk('app'), ...walk('components')].filter((f) => {
      const src = readFileSync(f, 'utf8')
      return /<DialogContent[\s>]/.test(src) && !/DialogDescription|aria-describedby/.test(src)
    })
    expect(offenders).toEqual([])
  })
})
