import { describe, expect, it } from 'vitest'
import { lazyValue } from '@/lib/i18n/global'

describe('lazyValue', () => {
  it('se comporte comme un tableau : map, spread, entries, JSON, Array.isArray', () => {
    let n = 0
    const list = lazyValue(() => [{ label: `a${n}` }, { label: 'b' }])
    expect(Array.isArray(list)).toBe(true)
    expect(list.length).toBe(2)
    expect(list.map((x) => x.label)).toEqual(['a0', 'b'])
    expect([...list].length).toBe(2)
    expect(Object.entries(list).length).toBe(2)
    expect(JSON.stringify(list)).toContain('"b"')
    n = 1
    expect(list[0].label).toBe('a1') // reconstruit à chaque accès
  })

  it('se comporte comme un objet : clés, entries, in, spread', () => {
    const map = lazyValue(() => ({ A: 'x', B: 'y' }) as Record<string, string>)
    expect(Object.keys(map)).toEqual(['A', 'B'])
    expect(Object.entries(map)).toEqual([['A', 'x'], ['B', 'y']])
    expect('A' in map).toBe(true)
    expect({ ...map }).toEqual({ A: 'x', B: 'y' })
    expect(map.C).toBeUndefined()
  })
})
