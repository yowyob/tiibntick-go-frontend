import type { Translator } from '@/lib/i18n/messages'

/**
 * Translator for code that runs outside a component (services, helpers, event handlers' error messages).
 * The provider keeps it in step with the active language; components themselves use `useT()` so that they
 * re-render when the language changes.
 *
 * It lives on `globalThis` so that every copy of this module (separate bundle chunks, reset module registries
 * in tests) reads the same translator.
 */
const SLOT = Symbol.for('tiibntick.i18n.globalTranslator')
type Holder = { [SLOT]?: Translator }

export function setGlobalTranslator(t: Translator): void {
  ;(globalThis as Holder)[SLOT] = t
}

export const translate: Translator = ((key: string, params?: Record<string, unknown>) => {
  const current = (globalThis as Holder)[SLOT]
  return current ? (current as (k: string, p?: Record<string, unknown>) => string)(key, params) : key
}) as Translator

/**
 * For label tables declared at module level (status names, plan features…): the table is rebuilt on each access,
 * so it reads the active language instead of freezing the one that was active when the module loaded.
 */
export function lazyValue<T extends object>(build: () => T): T {
  const probe = build()
  const target = (Array.isArray(probe) ? [] : {}) as T
  return new Proxy(target, {
    get: (_t, prop) => {
      const value = Reflect.get(build() as object, prop)
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(build()) : value
    },
    has: (_t, prop) => Reflect.has(build() as object, prop),
    ownKeys: () => Reflect.ownKeys(build() as object),
    getOwnPropertyDescriptor: (_t, prop) => {
      const d = Reflect.getOwnPropertyDescriptor(build() as object, prop)
      if (!d) return undefined
      // An array's own `length` is non-configurable on the target: the proxy must report it that way.
      return Array.isArray(target) && prop === 'length' ? { ...d, configurable: false } : { ...d, configurable: true }
    },
  })
}
