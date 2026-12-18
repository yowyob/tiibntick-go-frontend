import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8')

describe('provider order', () => {
  it("les providers montés AU-DESSUS de I18nProvider n'utilisent pas useT (le hook y lèverait une erreur)", () => {
    const layout = read('app/layout.tsx')
    const above = layout.slice(0, layout.indexOf('<I18nProvider')).includes('<AuthProvider>')
    expect(above).toBe(true) // AuthProvider wraps I18nProvider: it needs the global translator
    expect(read('context/AuthContext.tsx')).not.toMatch(/\buseT\(/)
    expect(read('context/AuthContext.tsx')).not.toMatch(/\buseI18n\(/)
  })
})
