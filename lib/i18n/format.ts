import type { Language } from './config'

/**
 * Renders a message template for one reader, exactly like the Core's MessageFormatter so the same text
 * gives the same sentence on the server and in the browser.
 *
 *   {{name}}                                   plain value
 *   {{amount:money}}  {{amount:money|XAF}}      amount with its currency (French: "1 500 XAF", English: "XAF 1,500")
 *   {{n:number}}                               grouped number
 *   {{when:date}} {{when:time}} {{when:datetime}}   localised, Africa/Douala unless `zone` is given
 *   {{km:distance}}                            kilometres, metres below 1 km
 *   {{count:plural|one=# parcel|other=# parcels}}  plural choice, "#" is the number
 *
 * A parameter that is not supplied is left as written so a missing value is visible; a malformed token is
 * emitted verbatim. Never throws.
 */
export type Params = Record<string, unknown>

const DEFAULT_ZONE = 'Africa/Douala'
const DEFAULT_CURRENCY = 'XAF'
const ZERO_DECIMAL = new Set(['XAF', 'XOF'])

export function formatMessage(template: string, language: Language, params: Params = {}): string {
  if (!template || !template.includes('{{')) return template
  let out = ''
  let i = 0
  while (i < template.length) {
    const open = template.indexOf('{{', i)
    if (open < 0) {
      out += template.slice(i)
      break
    }
    const close = template.indexOf('}}', open + 2)
    if (close < 0) {
      out += template.slice(i)
      break
    }
    out += template.slice(i, open)
    out += renderToken(template.slice(open + 2, close), template.slice(open, close + 2), language, params)
    i = close + 2
  }
  return out
}

function renderToken(body: string, verbatim: string, language: Language, params: Params): string {
  try {
    let spec = body
    let args: string | null = null
    const bar = spec.indexOf('|')
    if (bar >= 0) {
      args = spec.slice(bar + 1)
      spec = spec.slice(0, bar)
    }
    let name = spec
    let format: string | null = null
    const colon = spec.indexOf(':')
    if (colon >= 0) {
      name = spec.slice(0, colon)
      format = spec.slice(colon + 1).trim().toLowerCase()
    }
    name = name.trim()
    if (!name || !Object.prototype.hasOwnProperty.call(params, name)) return verbatim
    const value = params[name]
    if (value === null || value === undefined) return ''
    if (!format) return String(value)
    switch (format) {
      case 'plural':
        return plural(value, args, language)
      case 'money':
        return money(value, args, language, params)
      case 'number':
        return number(value, language)
      case 'date':
        return temporal(value, language, params, { dateStyle: 'medium' })
      case 'time':
        return temporal(value, language, params, { timeStyle: 'short' })
      case 'datetime':
        return temporal(value, language, params, { dateStyle: 'medium', timeStyle: 'short' })
      case 'distance':
        return distance(value, language)
      default:
        return String(value)
    }
  } catch {
    return verbatim
  }
}

function toNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(String(value).trim().replace(/\s/g, ''))
  if (!Number.isFinite(n)) throw new Error('not a number')
  return n
}

function number(value: unknown, language: Language): string {
  const n = toNumber(value)
  return new Intl.NumberFormat(language, { maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n)
}

function pluralCategory(n: number, language: Language): 'one' | 'other' {
  // CLDR: French treats 0 and 1 as singular, English only 1.
  if (language === 'fr') return n >= 0 && n < 2 ? 'one' : 'other'
  return n === 1 ? 'one' : 'other'
}

function plural(value: unknown, args: string | null, language: Language): string {
  const n = toNumber(value)
  const cases = new Map<string, string>()
  for (const c of (args ?? '').split('|')) {
    const eq = c.indexOf('=')
    if (eq > 0) cases.set(c.slice(0, eq).trim().toLowerCase(), c.slice(eq + 1))
  }
  const chosen = (n === 0 && cases.get('zero')) || cases.get(pluralCategory(n, language)) || cases.get('other')
  if (chosen === undefined) return number(value, language)
  return chosen.replace(/#/g, number(value, language))
}

function money(value: unknown, args: string | null, language: Language, params: Params): string {
  const amount = toNumber(value)
  const currency = (args && args.trim() ? args : String(params.currency ?? DEFAULT_CURRENCY)).trim().toUpperCase()
  const zeroDecimal = ZERO_DECIMAL.has(currency)
  const digits = new Intl.NumberFormat(language, {
    minimumFractionDigits: zeroDecimal ? 0 : Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: zeroDecimal ? 0 : 2,
  }).format(amount)
  // French writes the unit after the number, English before it.
  return language === 'fr' ? `${digits} ${currency}` : `${currency} ${digits}`
}

function distance(value: unknown, language: Language): string {
  const km = toNumber(value)
  if (Math.abs(km) < 1) {
    return `${new Intl.NumberFormat(language, { maximumFractionDigits: 0 }).format(km * 1000)} m`
  }
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(km)} km`
}

function temporal(
  value: unknown,
  language: Language,
  params: Params,
  style: Intl.DateTimeFormatOptions,
): string {
  const date = value instanceof Date ? value : typeof value === 'number' ? new Date(value) : new Date(String(value))
  if (Number.isNaN(date.getTime())) throw new Error('not a date')
  let timeZone = DEFAULT_ZONE
  if (typeof params.zone === 'string') {
    try {
      new Intl.DateTimeFormat(language, { timeZone: params.zone })
      timeZone = params.zone
    } catch {
      /* keep the platform zone */
    }
  }
  return new Intl.DateTimeFormat(language, { ...style, timeZone }).format(date)
}
