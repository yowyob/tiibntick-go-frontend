// Rafraîchit tests/fixtures/core-routes.json depuis la spécification OpenAPI publiée par le Core.
// Usage : node scripts/refresh-core-contract.mjs [url]   (défaut : $TNT_CORE_URL/v3/api-docs)
import fs from 'node:fs'
const base = (process.env.TNT_CORE_URL || 'https://tiibntick-core.yowyob.com').replace(/\/$/, '')
const url = process.argv[2] || `${base}/v3/api-docs`
const spec = await (await fetch(url)).json()
const METHODS = ['get', 'post', 'put', 'patch', 'delete']
const paths = Object.fromEntries(
  Object.entries(spec.paths).sort().map(([p, v]) => [p, METHODS.filter((m) => m in v).map((m) => m.toUpperCase()).sort()]),
)
fs.writeFileSync(new URL('../tests/fixtures/core-routes.json', import.meta.url), JSON.stringify({ source: url, fetchedAt: new Date().toISOString().slice(0, 10), paths }))
console.log(Object.keys(paths).length, 'routes écrites')
