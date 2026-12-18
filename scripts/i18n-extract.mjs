#!/usr/bin/env node
/**
 * One-shot extraction of the French UI texts hard-coded in JSX into message keys.
 *
 *   node scripts/i18n-extract.mjs            dry run: prints what it would change, writes nothing
 *   node scripts/i18n-extract.mjs --write    rewrites the sources (t('key', {params})) and appends the French
 *                                            texts to locales/fr.json (English is then added to locales/en.json)
 *
 * What it handles: JSX text (including text mixed with simple {expressions}, turned into {{params}}) and the
 * visible string attributes (placeholder, title, label, alt, aria-label...). What it leaves alone, and lists
 * as "skipped" for a manual pass: text mixed with nested elements, strings outside components.
 */
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const WRITE = process.argv.includes('--write')
const ONLY = process.argv.filter((a) => a.startsWith('--only=')).map((a) => a.slice(7))
const SKIP_DIRS = ['components/ui', 'node_modules', '.next']
const ATTRS = new Set(['placeholder', 'title', 'label', 'alt', 'aria-label', 'description', 'content', 'helperText', 'emptyLabel', 'text', 'desc', 'cta', 'subtitle', 'heading', 'badge', 'tagline', 'caption', 'hint', 'tooltip', 'confirmLabel', 'cancelLabel', 'emptyText'])

const frPath = path.join(ROOT, 'locales/fr.json')
const fr = fs.existsSync(frPath) ? JSON.parse(fs.readFileSync(frPath, 'utf8')) : { common: {}, go: {} }
fr.go ??= {}
fr.common ??= {}
const byText = new Map() // french text -> key (reuse across files)
for (const ns of Object.keys(fr)) for (const [k, v] of Object.entries(fr[ns])) byText.set(v, `${ns === 'common' ? 'common:' : ''}${k}`)
const taken = new Set([...Object.values(fr).flatMap((m) => Object.keys(m))])

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    const rel = path.relative(ROOT, p)
    if (SKIP_DIRS.some((d) => rel === d || rel.startsWith(d + '/'))) return []
    if (e.isDirectory()) return walk(p)
    return /\.tsx$/.test(e.name) ? [p] : []
  })

const BRAND_PARTS = new Set(['TiiB', 'n', 'Tick', 'Tick.', 'TiiBnTick', 'Tiib', 'FCFA', 'XAF', 'km', 'min', 'kg'])
const hasLetters = (s) => /\p{L}/u.test(s)
const norm = (s) => s.replace(/\s+/g, ' ').trim()
const ENTITIES = { '&apos;': "'", '&#39;': "'", '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&nbsp;': '\u00a0', '&rsquo;': '\u2019', '&lsquo;': '\u2018', '&laquo;': '«', '&raquo;': '»', '&hellip;': '…', '&middot;': '·', '&bull;': '•', '&eacute;': 'é', '&egrave;': 'è', '&agrave;': 'à', '&ndash;': '–', '&mdash;': '—' }
const decode = (s) => s.replace(/&[a-zA-Z0-9#]+;/g, (m) => ENTITIES[m] ?? m)

function slug(text) {
  const words = text
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\{\{[^}]*\}\}/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
  return words.slice(0, 5).join('_') || 'text'
}
function scopeOf(rel) {
  const parts = rel.replace(/\.tsx$/, '').split('/').filter((p) => !['app', 'components', 'page', 'index'].includes(p))
  return parts.map((p) => p.replace(/[\[\]]/g, '').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase()).join('.') || 'app'
}
function keyFor(scope, text) {
  const existing = byText.get(text)
  if (existing) return existing
  let base = `${scope}.${slug(text)}`
  let key = base
  for (let i = 2; taken.has(key); i++) key = `${base}_${i}`
  taken.add(key)
  fr.go[key] = text
  byText.set(text, key)
  return key
}

function enclosingComponent(node) {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isFunctionDeclaration(n) && n.name && /^[A-Z]/.test(n.name.text)) return n
    if (ts.isFunctionDeclaration(n) && !n.name && n.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) return n
    if ((ts.isArrowFunction(n) || ts.isFunctionExpression(n)) && ts.isVariableDeclaration(n.parent) && ts.isIdentifier(n.parent.name) && /^[A-Z]/.test(n.parent.name.text)) return n
    if ((ts.isArrowFunction(n) || ts.isFunctionExpression(n)) && ts.isCallExpression(n.parent) && ts.isVariableDeclaration(n.parent.parent) && ts.isIdentifier(n.parent.parent.name) && /^[A-Z]/.test(n.parent.parent.name.text)) return n // memo(...) / forwardRef(...)
  }
  return null
}

const stats = { files: 0, replaced: 0, skipped: [] }
const files = walk(path.join(ROOT, 'app')).concat(walk(path.join(ROOT, 'components')))

for (const file of files) {
  const rel = path.relative(ROOT, file)
  if (ONLY.length && !ONLY.some((o) => rel.includes(o))) continue
  const src = fs.readFileSync(file, 'utf8')
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const edits = [] // {start,end,text}
  const needT = new Set()
  const scope = scopeOf(rel)

  // A file that already uses `t` as a name (parameter, variable) would be shadowed: leave it for a manual pass.
  let tTaken = false
  const findT = (n) => {
    const isHook = ts.isVariableDeclaration(n) && n.initializer && /^useT\(\)$/.test(n.initializer.getText())
    if (!isHook && (ts.isParameter(n) || ts.isVariableDeclaration(n) || ts.isBindingElement(n)) && ts.isIdentifier(n.name) && n.name.text === 't') tTaken = true
    ts.forEachChild(n, findT)
  }
  findT(sf)
  const isClient = /^\s*(['"])use client\1/.test(src) || /\buse[A-Z]\w*\(/.test(src)
  // `t` already used as a name in this file: use `tr` there (still one hook per component).
  const TN = tTaken ? 'tr' : 't'
  if (tTaken && /\btr\b/.test(src) && !/const tr = useT\(\)/.test(src)) {
    stats.skipped.push(`${rel}: whole file skipped — uses both 't' and 'tr'`)
    continue
  }
  if (!isClient) {
    const reason = "looks like a server component (no 'use client' and no hooks)"
    if (/[àâçéèêëîïôûùüÿœÀÉÈ]/.test(src)) stats.skipped.push(`${rel}: whole file skipped — ${reason}`)
    continue
  }

  const exprName = (e, used) => {
    let name = 'value'
    if (ts.isIdentifier(e)) name = e.text
    else if (ts.isPropertyAccessExpression(e)) name = e.name.text
    else if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) name = e.expression.name.text
    else if (ts.isElementAccessExpression(e) || ts.isNonNullExpression(e)) name = 'value'
    name = name.replace(/[^A-Za-z0-9_]/g, '') || 'value'
    let n = name
    for (let i = 2; used.has(n); i++) n = name + i
    used.add(n)
    return n
  }
  const simpleExpr = (e) => {
    if (!e) return false
    if (ts.isIdentifier(e) || ts.isNumericLiteral(e)) return true
    if (ts.isPropertyAccessExpression(e) || ts.isNonNullExpression(e)) return simpleExpr(e.expression)
    if (ts.isParenthesizedExpression(e)) return simpleExpr(e.expression)
    if (ts.isCallExpression(e)) return e.arguments.every((a) => simpleExpr(a) || ts.isStringLiteral(a)) && simpleExpr(e.expression)
    if (ts.isBinaryExpression(e)) return ['+', '-', '*', '||', '??'].includes(e.operatorToken.getText()) && simpleExpr(e.left) && simpleExpr(e.right)
    if (ts.isConditionalExpression(e)) return false
    return false
  }

  // A complex expression ends a run of text just like an element does: the text on either side is translated
  // on its own, the expression is left untouched.
  const isElement = (c) =>
    ts.isJsxElement(c) || ts.isJsxSelfClosingElement(c) || ts.isJsxFragment(c) || (ts.isJsxExpression(c) && (!c.expression || !simpleExpr(c.expression)))
  const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1

  /** Translates each run of text/simple-expressions between element children (icon + label, text + link...). */
  const handleChildren = (node, children) => {
    const runs = []
    let cur = []
    for (const c of children) {
      if (isElement(c)) {
        if (cur.length) runs.push(cur)
        cur = []
      } else cur.push(c)
    }
    if (cur.length) runs.push(cur)
    for (const run of runs) handleRun(node, children, run)
  }

  const handleRun = (node, all, run) => {
    const texts = run.filter((c) => ts.isJsxText(c))
    if (!texts.some((t) => hasLetters(t.text))) return
    const exprs = run.filter((c) => ts.isJsxExpression(c))
    if (exprs.some((e) => !e.expression || !simpleExpr(e.expression))) {
      stats.skipped.push(`${rel}:${lineOf(node)} complex expression: ${norm(texts.map((t) => t.text).join('…')).slice(0, 70)}`)
      return
    }
    const comp = enclosingComponent(node)
    if (!comp) {
      stats.skipped.push(`${rel}:${lineOf(node)} outside a component: ${norm(texts.map((t) => t.text).join(' ')).slice(0, 70)}`)
      return
    }
    const used = new Set()
    const params = []
    let template = ''
    for (const c of run) {
      if (ts.isJsxText(c)) template += c.text
      else {
        const n = exprName(c.expression, used)
        params.push([n, c.expression.getText()])
        template += `{{${n}}}`
      }
    }
    const text = decode(template).replace(/\s+/g, ' ').trim()
    if (BRAND_PARTS.has(text) || text.length <= 1) return
    if (!hasLetters(text.replace(/\{\{[^}]*\}\}/g, ''))) return
    const key = keyFor(scope, text)
    const call = params.length ? `${TN}('${key}', { ${params.map(([n, e]) => (n === e ? n : `${n}: ${e}`)).join(', ')} })` : `${TN}('${key}')`
    const first = run[0]
    const last = run[run.length - 1]
    // JSX keeps a space that sits on the same line as a sibling element (`<Icon /> Retour`): keep it explicit.
    const lead = ts.isJsxText(first) ? first.text.match(/^\s*/)[0] : ''
    const trail = ts.isJsxText(last) ? last.text.match(/\s*$/)[0] : ''
    const hasPrev = all.indexOf(first) > 0
    const hasNext = all.indexOf(last) < all.length - 1
    // edit range: from the first non-whitespace char of the run to the last one (leave layout whitespace alone)
    const startPos = first.pos + (ts.isJsxText(first) ? lead.length : 0)
    const endPos = last.end - (ts.isJsxText(last) ? trail.length : 0)
    edits.push({ start: startPos, end: endPos, text: `{${call}}` })
    needT.add(comp)
    stats.replaced++
  }

  const visit = (node) => {
    if (ts.isJsxElement(node)) {
      handleChildren(node, [...node.children])
    } else if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer) && ATTRS.has(node.name.getText())) {
      const text = node.initializer.text
      if (hasLetters(text) && /[\s]|[àâçéèêëîïôûùüÿœ]/i.test(text) || (hasLetters(text) && ATTRS.has(node.name.getText()) && /^[A-ZÀ-Ý]/.test(text))) {
        const comp = enclosingComponent(node)
        if (comp) {
          const key = keyFor(scope, norm(decode(text)))
          edits.push({ start: node.initializer.getStart(sf), end: node.initializer.end, text: `{${TN}('${key}')}` })
          needT.add(comp)
          stats.replaced++
        } else stats.skipped.push(`${rel}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1} attr outside component: ${text.slice(0, 60)}`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  if (!edits.length) continue
  stats.files++

  // overlapping edits (nested elements both matched): keep the outer-most only by start order and no overlap
  edits.sort((a, b) => a.start - b.start)
  const clean = []
  for (const e of edits) if (!clean.length || e.start >= clean[clean.length - 1].end) clean.push(e)

  // `const t = useT()` at the top of each component that needs it. Block bodies get a one-line insertion;
  // expression-bodied arrows become `{ const t = useT(); return (…) }` through two zero-length insertions, so the
  // text edits inside them still apply.
  const inserts = []
  for (const comp of needT) {
    const body = comp.body
    if (!body) continue
    if (ts.isBlock(body)) {
      if (!new RegExp('\\bconst ' + TN + ' = useT\\(\\)').test(body.getText())) inserts.push({ start: body.getStart(sf) + 1, end: body.getStart(sf) + 1, text: `\n  const ${TN} = useT()` })
    } else {
      inserts.push({ start: body.getStart(sf), end: body.getStart(sf), text: `{\n  const ${TN} = useT()\n  return (\n` })
      inserts.push({ start: body.end, end: body.end, text: '\n  )\n}' })
    }
  }
  const all = [...clean, ...inserts]
  all.sort((a, b) => b.start - a.start || (a.end === a.start ? -1 : 1))
  let out = src
  for (const e of all) out = out.slice(0, e.start) + e.text + out.slice(e.end)
  if (!/from '@\/context\/I18nContext'/.test(out) || !/\buseT\b/.test(out.split('\n').filter((l) => l.includes('I18nContext')).join(''))) {
    const m = out.match(/^(['"]use client['"]\s*;?\s*\n)/)
    const imp = "import { useT } from '@/context/I18nContext'\n"
    out = m ? out.replace(m[0], m[0] + imp) : imp + out
  }
  if (WRITE) fs.writeFileSync(file, out)
}

if (WRITE) fs.writeFileSync(frPath, JSON.stringify(fr, null, 2) + '\n')
console.log(JSON.stringify({ filesChanged: stats.files, replaced: stats.replaced, newKeys: Object.keys(fr.go).length, skipped: stats.skipped.length }, null, 1))
fs.writeFileSync(path.join(ROOT, 'scripts/.i18n-skipped.txt'), stats.skipped.join('\n') + '\n')
