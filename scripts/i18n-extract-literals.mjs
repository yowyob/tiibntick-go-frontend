#!/usr/bin/env node
/**
 * Second pass of the extraction: French string literals in code (toasts, error messages, labels in data,
 * services) that the JSX pass could not see.
 *
 *   node scripts/i18n-extract-literals.mjs            dry run
 *   node scripts/i18n-extract-literals.mjs --write    rewrite sources + append French texts to locales/fr.json
 *
 * In a component the literal becomes `t('key')` (hook added when missing); in a plain function it becomes
 * `translate('key')` from lib/i18n/global. Module-level literals (evaluated at import time) are listed for a
 * manual pass.
 */
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const WRITE = process.argv.includes('--write')
const ONLY = process.argv.filter((a) => a.startsWith('--only=')).map((a) => a.slice(7))
const DIRS = ['app', 'components', 'context', 'lib', 'services', 'hooks']
const SKIP = ['app/api', 'lib/server', 'components/ui', 'app/legal', 'lib/i18n', 'lib/centralAfricaData.ts', 'context/I18nContext.tsx', 'node_modules', '.next']
const SKIP_KEYS = new Set(['value', 'id', 'key', 'type', 'href', 'src', 'status', 'kind', 'role', 'className', 'variant', 'name', 'path', 'icon', 'tab', 'method', 'color', 'size', 'target', 'rel', 'mode', 'code', 'unit', 'currency', 'userType', 'step', 'view'])
const FR_WORDS = /\b(le|la|les|des|du|une|vous|votre|vos|pour|avec|sans|erreur|impossible|enregistr\w*|annul\w*|valid\w*|supprim\w*|modifi\w*|aucun\w*|chargement|veuillez|envoy\w*|retour|suivant|ajout\w*|ferm\w*|recherch\w*|livraisons?|colis|paiement|tous|toutes|mission\w*|compte|profil|échec|refus\w*|réussi\w*|succès|demande\w*|connect\w*|session|requis\w*|obligatoire\w*)\b/i

// Labels with no accent ("Camion", "Nom manquant") that the French heuristics cannot recognise: taken by position.
const LABEL_KEYS = new Set(['title', 'description', 'label', 'message', 'text', 'placeholder', 'hint', 'tagline', 'badge', 'emptyLabel', 'subtitle', 'heading', 'caption', 'tooltip'])
const KEEP = new Set(['TiiBnTick', 'Mobile Money', 'Orange Money', 'Admin', 'Dashboard', 'Standard', 'Notification', 'Point', 'Freelancer', 'Scooter', 'Moto', 'Menu', 'Client', 'Support', 'SLA', 'PDF', 'CSV', 'Documents', 'Destination', 'Active', 'Inactive', 'Continuer'])
const SKIP_CTX_FILES = /RecipientInfoStep|SenderInfoStep|lib\/server|app\/layout|MapLeaflet|geocoding|routing\.ts/
function ctxLabel(node, text, rel) {
  if (SKIP_CTX_FILES.test(rel) || KEEP.has(text) || !/^[A-ZÀ-Ý]/.test(text) || text.length < 3 || /^[A-Z0-9_ ]+$/.test(text)) return false
  const p = node.parent
  if (ts.isPropertyAssignment(p) && p.initializer === node && ts.isIdentifier(p.name) && LABEL_KEYS.has(p.name.text)) return true
  if (ts.isCallExpression(p) && /^(toast(\.\w+)?|setError|alert|showNotification)$/.test(p.expression.getText())) return true
  if (ts.isNewExpression(p) && /Error$/.test(p.expression.getText()) && !/^[A-Za-z ]+(failed|error|found)$/i.test(text)) return true
  if (ts.isBinaryExpression(p) && p.operatorToken.getText() === '||' && p.right === node) return true
  if (ts.isConditionalExpression(p) && (p.whenTrue === node || p.whenFalse === node) && /\p{Ll}{2}/u.test(text)) return true
  return false
}

const frPath = path.join(ROOT, 'locales/fr.json')
const fr = JSON.parse(fs.readFileSync(frPath, 'utf8'))
fr.go ??= {}
const byText = new Map()
for (const ns of Object.keys(fr)) for (const [k, v] of Object.entries(fr[ns])) byText.set(v, `${ns === 'common' ? 'common:' : ''}${k}`)
const taken = new Set(Object.values(fr).flatMap((m) => Object.keys(m)))

const walk = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name)
        const rel = path.relative(ROOT, p)
        if (SKIP.some((d) => rel === d || rel.startsWith(d + '/'))) return []
        if (e.isDirectory()) return walk(p)
        return /\.(ts|tsx)$/.test(e.name) && !/\.test\.|\.d\.ts$/.test(e.name) ? [p] : []
      })
    : []

const slug = (text) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\{\{[^}]*\}\}/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 5).join('_') || 'text'
const scopeOf = (rel) =>
  rel.replace(/\.(tsx?)$/, '').split('/').filter((p) => !['app', 'components', 'page', 'index'].includes(p)).map((p) => p.replace(/[\[\]]/g, '').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase()).join('.') || 'app'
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

const looksFrench = (s) => {
  const t = s.trim()
  if (t.length < 2 || !/\p{L}/u.test(t)) return false
  if (/^[A-Z0-9_]+$/.test(t)) return false // enum-like
  if (/^[a-z0-9_.\-/:#@]+$/.test(t)) return false // identifier, url, class list
  if (/[àâçéèêëîïôûùüÿœÀÉÈÊÔ]/.test(t)) return /\s|^[A-ZÀ-Ý]/.test(t) || t.length > 3
  return /[A-Z]/.test(t[0]) && FR_WORDS.test(t) && (/\s/.test(t) || FR_WORDS.test(t))
}

const isComponentName = (n) => /^[A-Z]/.test(n) && !/^[A-Z0-9_]+$/.test(n)
const enclosingComponent = (node) => {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isFunctionDeclaration(n) && n.name && isComponentName(n.name.text)) return n
    if (ts.isFunctionDeclaration(n) && !n.name && n.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) return n
    if ((ts.isArrowFunction(n) || ts.isFunctionExpression(n)) && ts.isVariableDeclaration(n.parent) && ts.isIdentifier(n.parent.name) && isComponentName(n.parent.name.text)) return n
    if ((ts.isArrowFunction(n) || ts.isFunctionExpression(n)) && ts.isCallExpression(n.parent) && ts.isVariableDeclaration(n.parent.parent) && ts.isIdentifier(n.parent.parent.name) && isComponentName(n.parent.parent.name.text)) return n
  }
  return null
}
const insideFunction = (node) => {
  for (let n = node.parent; n; n = n.parent) if (ts.isFunctionLike(n) || ts.isMethodDeclaration(n)) return true
  return false
}

const skipped = []
let replaced = 0
let changedFiles = 0
const files = DIRS.flatMap((d) => walk(path.join(ROOT, d)))

for (const file of files) {
  const rel = path.relative(ROOT, file)
  if (ONLY.length && !ONLY.some((o) => rel.includes(o))) continue
  const src = fs.readFileSync(file, 'utf8')
  const isTsx = file.endsWith('.tsx')
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, isTsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const scope = scopeOf(rel)
  const isClient = /^\s*(['"])use client\1/.test(src) || /\buse[A-Z]\w*\(/.test(src)
  let tTaken = false
  const findT = (n) => {
    if ((ts.isParameter(n) || ts.isVariableDeclaration(n) || ts.isBindingElement(n)) && ts.isIdentifier(n.name) && n.name.text === 't') tTaken = true
    ts.forEachChild(n, findT)
  }
  findT(sf)
  const TN = tTaken ? 'tr' : 't'
  const edits = []
  const needT = new Set()
  let needTranslate = false
  let needLazy = false
  const wrapped = new Set()
  const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1

  const exprName = (e, used) => {
    let name = 'value'
    if (ts.isIdentifier(e)) name = e.text
    else if (ts.isPropertyAccessExpression(e)) name = e.name.text
    else if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) name = e.expression.name.text
    name = name.replace(/[^A-Za-z0-9_]/g, '') || 'value'
    let n = name
    for (let i = 2; used.has(n); i++) n = name + i
    used.add(n)
    return n
  }

  const excludedParent = (node) => {
    const p = node.parent
    if (!p) return true
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isCaseClause(p) || ts.isExternalModuleReference(p)) return true
    if (ts.isImportTypeNode?.(p)) return true
    if (ts.isPropertyAssignment(p) && p.name === node) return true
    if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && SKIP_KEYS.has(p.name.text)) return true
    if (ts.isElementAccessExpression(p) && p.argumentExpression === node) return true
    if (ts.isBinaryExpression(p) && ['===', '!==', '==', '!='].includes(p.operatorToken.getText())) return true
    if (ts.isJsxAttribute(p)) return !['placeholder', 'title', 'label', 'alt', 'aria-label', 'description'].includes(p.name.getText())
    if (ts.isCallExpression(p)) {
      const callee = p.expression.getText()
      if (/^(console\.|require$|import$|fetch$|axios|cn$|clsx$|new URL|Symbol|JSON\.|localStorage|sessionStorage|Object\.|Number|parseInt)/.test(callee) || /\.(includes|startsWith|endsWith|indexOf|match|test|replace|split|get|has|set|getItem|setItem|removeItem|append|post|put|patch|delete|toLocale\w*)$/.test(callee)) return true
      if (/^(t|tr|translate)$/.test(callee)) return true
    }
    if (ts.isTaggedTemplateExpression(p)) return true
    if (ts.isTypeReferenceNode(p) || ts.isTypeAliasDeclaration(p)) return true
    if (ts.isEnumMember(p)) return true
    return false
  }

  const handle = (node, text, params) => {
    const decoded = text.replace(/\s+/g, ' ').trim()
    if (!looksFrench(decoded.replace(/\{\{[^}]*\}\}/g, ' x ')) && !ctxLabel(node, decoded, rel)) return
    if (excludedParent(node)) return
    const comp = enclosingComponent(node)
    const inFn = insideFunction(node)
    let lazyInit = null
    if (!comp && !inFn) {
      // Module-level label tables: translate lazily so the active language is read on each access.
      if (/RecipientInfoStep|SenderInfoStep/.test(rel)) return // place names (cities), not UI texts
      for (let n = node.parent; n; n = n.parent) {
        if (ts.isVariableDeclaration(n) && n.initializer && ts.isVariableStatement(n.parent?.parent) && ts.isSourceFile(n.parent.parent.parent)) {
          let init = n.initializer
          while (ts.isAsExpression(init) || ts.isSatisfiesExpression?.(init) || ts.isParenthesizedExpression(init)) init = init.expression
          if (ts.isObjectLiteralExpression(init) || ts.isArrayLiteralExpression(init)) lazyInit = n.initializer
          break
        }
      }
      if (!lazyInit) {
        skipped.push(`${rel}:${lineOf(node)} module level: ${decoded.slice(0, 70)}`)
        return
      }
      if (!isClient && isTsx) return
    }
    if (!comp && !isClient && isTsx) {
      skipped.push(`${rel}:${lineOf(node)} server file: ${decoded.slice(0, 70)}`)
      return
    }
    const key = keyFor(scope, decoded)
    const fn = comp ? TN : 'translate'
    const call = params.length ? `${fn}('${key}', { ${params.map(([n, e]) => (n === e ? n : `${n}: ${e}`)).join(', ')} })` : `${fn}('${key}')`
    // inside JSX children `{...}` is already an expression; as an attribute value or code, plain call
    const inJsxAttr = ts.isJsxAttribute(node.parent)
    edits.push({ start: node.getStart(sf), end: node.end, text: inJsxAttr ? `{${call}}` : call })
    if (comp) needT.add(comp)
    else needTranslate = true
    if (lazyInit && !wrapped.has(lazyInit)) {
      wrapped.add(lazyInit)
      edits.push({ start: lazyInit.getStart(sf), end: lazyInit.getStart(sf), text: 'lazyValue(() => (' })
      edits.push({ start: lazyInit.end, end: lazyInit.end, text: '))' })
      needLazy = true
    }
    replaced++
  }

  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      handle(node, node.text, [])
    } else if (ts.isTemplateExpression(node)) {
      const used = new Set()
      const params = []
      let ok = true
      let template = node.head.text
      for (const span of node.templateSpans) {
        const e = span.expression
        const simple = (x) => ts.isIdentifier(x) || ts.isPropertyAccessExpression(x) || ts.isNonNullExpression(x) || ts.isNumericLiteral(x) ||
          (ts.isCallExpression(x) && x.arguments.every((a) => simple(a) || ts.isStringLiteral(a)) && simple(x.expression)) ||
          (ts.isParenthesizedExpression(x) && simple(x.expression)) ||
          (ts.isBinaryExpression(x) && ['+', '-', '*', '||', '??'].includes(x.operatorToken.getText()) && simple(x.left) && simple(x.right)) ||
          (ts.isElementAccessExpression(x) && simple(x.expression) && simple(x.argumentExpression)) || ts.isStringLiteral(x)
        if (!simple(e)) { ok = false; break }
        const n = exprName(e, used)
        params.push([n, e.getText()])
        template += `{{${n}}}` + span.literal.text
      }
      if (ok) handle(node, template, params)
      else if (looksFrench(template.replace(/\{\{[^}]*\}\}/g, ' x '))) skipped.push(`${rel}:${lineOf(node)} complex template: ${node.getText().slice(0, 70)}`)
      return // do not descend: inner literals belong to the expressions
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  if (!edits.length) continue
  changedFiles++

  edits.sort((a, b) => a.start - b.start)
  const clean = []
  for (const e of edits) if (!clean.length || e.start >= clean[clean.length - 1].end) clean.push(e)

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
  if (needT.size && !/import \{[^}]*\buseT\b[^}]*\} from '@\/context\/I18nContext'/.test(out)) {
    const m = out.match(/^(['"]use client['"]\s*;?\s*\n)/)
    const imp = "import { useT } from '@/context/I18nContext'\n"
    out = m ? out.replace(m[0], m[0] + imp) : imp + out
  }
  if ((needTranslate || needLazy) && !/from '@\/lib\/i18n\/global'/.test(out)) {
    const m = out.match(/^(['"]use client['"]\s*;?\s*\n)/)
    const names = [needTranslate ? 'translate' : null, needLazy ? 'lazyValue' : null].filter(Boolean).join(', ')
    const imp = `import { ${names} } from '@/lib/i18n/global'\n`
    out = m ? out.replace(m[0], m[0] + imp) : imp + out
  }
  if (WRITE) fs.writeFileSync(file, out)
}

if (WRITE) fs.writeFileSync(frPath, JSON.stringify(fr, null, 2) + '\n')
console.log(JSON.stringify({ filesChanged: changedFiles, replaced, skipped: skipped.length }, null, 1))
fs.writeFileSync(path.join(ROOT, 'scripts/.i18n-skipped-literals.txt'), skipped.join('\n') + '\n')
