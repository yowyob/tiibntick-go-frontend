import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'

type Seen = { method: string; path: string; query: URLSearchParams; body: any }
let server: http.Server
let seen: Seen[] = []
let routes: Array<{ match: (m: string, p: string) => boolean; reply: (s: Seen) => [number, unknown?, Record<string, string>?] }> = []

const on = (method: string, path: string | RegExp, reply: (s: Seen) => [number, unknown?, Record<string, string>?]) =>
  routes.push({ match: (m, p) => m === method && (typeof path === 'string' ? p === path : path.test(p)), reply })

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const url = new URL(req.url ?? '/', 'http://x')
      const s: Seen = { method: req.method ?? 'GET', path: url.pathname, query: url.searchParams, body: raw ? safe(raw) : undefined }
      seen.push(s)
      const r = routes.find((x) => x.match(s.method, s.path))
      if (!r) { res.writeHead(500); return res.end('no route ' + s.method + ' ' + s.path) }
      const [code, body, headers] = r.reply(s)
      const isText = typeof body === 'string'
      res.writeHead(code, { 'content-type': isText ? 'text/plain' : 'application/json', ...(headers ?? {}) })
      res.end(body === undefined ? '' : isText ? body : JSON.stringify(body))
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))
beforeEach(() => { seen = []; routes = [] })

function safe(raw: string) { try { return JSON.parse(raw) } catch { return raw } }
const last = () => seen[seen.length - 1]

describe('policiesService — tarification', () => {
  it('lit la grille du Core (m³, frais d\'attente, politique) et retombe sur la grille par défaut en 404', async () => {
    vi.resetModules()
    const s = await import('@/services/policiesService')
    on('GET', '/api/freelancers/FL1/policies', () => [200, { baseFee: 700, pricePerKg: 120, pricePerKm: 60, pricePerCbm: 900, fragileSurcharge: 250, perishableSurcharge: 350, waitingFeePerMinute: 40, currency: 'FCFA', policyId: 'P1', source: 'POLICY' }])
    on('GET', '/api/freelancers/FL2/policies', () => [404])
    expect(await s.getPricing('FL1')).toMatchObject({ baseFee: 700, pricePerM3: 900, waitFeeEnabled: true, waitFeePerMin: 40, currency: 'XAF', policyId: 'P1', source: 'POLICY' })
    expect(await s.getPricing('FL2')).toMatchObject({ baseFee: 500, waitFeeEnabled: false, source: 'PLATFORM_DEFAULT' })
  })

  it('envoie toute la grille, et 0 pour les frais d\'attente désactivés', async () => {
    vi.resetModules()
    const s = await import('@/services/policiesService')
    on('PUT', '/api/freelancers/FL1/policies', (r) => [200, { ...r.body, policyId: 'P2', source: 'POLICY' }])
    const saved = await s.updatePricing('FL1', { ...s.DEFAULT_PRICING, baseFee: 900, pricePerM3: 1500, waitFeeEnabled: false, waitFeePerMin: 70 })
    expect(last().body).toMatchObject({ baseFee: 900, pricePerCbm: 1500, waitingFeePerMinute: 0, currency: 'XAF' })
    expect(saved).toMatchObject({ baseFee: 900, waitFeeEnabled: false, policyId: 'P2' })
    await s.updatePricing('FL1', { ...s.DEFAULT_PRICING, waitFeeEnabled: true, waitFeePerMin: 70 })
    expect(last().body.waitingFeePerMinute).toBe(70)
  })
})

describe('policiesService — éligibilité', () => {
  it('traduit jours et colis du Core, liste toujours les 7 jours', async () => {
    vi.resetModules()
    const s = await import('@/services/policiesService')
    on('GET', '/api/freelancers/FL1/eligibility', () => [200, {
      availability: [{ day: 'MONDAY', start: '07:00', end: '12:00', active: true }, { day: 'FRIDAY', start: '08:00', end: '18:00', active: true }],
      acceptedPackages: ['standard', 'FRAGILE', 'OVERSIZED'], minWeightKg: 1, maxWeightKg: 25,
    }])
    const e = await s.getEligibility('FL1')
    expect(e.availability).toHaveLength(7)
    expect(e.availability[0]).toMatchObject({ day: 'MONDAY', start: '07:00', end: '12:00', active: true })
    // le nom du jour se lit à l'affichage, dans la langue du moment (jamais figé dans les données)
    expect(s.dayLabel('MONDAY')).toBe('Lundi')
    // jour non listé alors que d'autres le sont ⇒ pas de travail ce jour-là
    expect(e.availability.find((d) => d.day === 'TUESDAY')?.active).toBe(false)
    expect(e.acceptedPackages).toEqual(['STANDARD', 'FRAGILE']) // OVERSIZED : code que le matching ne sait pas interpréter
    expect(e).toMatchObject({ minWeightKg: 1, maxWeightKg: 25 })
  })

  it('404 = rien d\'enregistré (valeurs par défaut) ; l\'enregistrement envoie codes de jours et colis', async () => {
    vi.resetModules()
    const s = await import('@/services/policiesService')
    on('GET', '/api/freelancers/FL9/eligibility', () => [404])
    on('PUT', '/api/freelancers/FL9/eligibility', (r) => [200, r.body])
    const def = await s.getEligibility('FL9')
    expect(def.acceptedPackages).toEqual(['STANDARD', 'DOCUMENT'])
    await s.updateEligibility('FL9', { ...def, acceptedPackages: ['PERISHABLE'], minWeightKg: null, maxWeightKg: 12 })
    expect(last().body).toMatchObject({ acceptedPackages: ['PERISHABLE'], minWeightKg: null, maxWeightKg: 12 })
    expect(last().body.availability[0]).toEqual({ day: 'MONDAY', start: '08:00', end: '18:00', active: true })
  })
})

describe('billingTemplatesService', () => {
  const tpl = { templateCode: 'TPL-FRAGILE', name: 'Fragile', applicableTo: ['FREELANCER_ORG'], active: true, parameters: [{ key: 'basePrice', labelFr: 'Prix de base', defaultValue: '800', minValue: '100', maxValue: '50000', unit: 'XAF', type: 'MONEY' }] }

  it('liste le catalogue pour un livreur indépendant', async () => {
    vi.resetModules()
    const s = await import('@/services/billingTemplatesService')
    on('GET', '/api/v1/billing/templates', () => [200, [tpl]])
    const list = await s.listTemplates()
    expect(last().query.get('ownerType')).toBe('FREELANCER_ORG')
    expect(list[0]).toMatchObject({ templateCode: 'TPL-FRAGILE', parameters: [{ key: 'basePrice', defaultValue: '800', unit: 'XAF' }] })
  })

  it('simule un prix avec le scénario et les paramètres choisis', async () => {
    vi.resetModules()
    const s = await import('@/services/billingTemplatesService')
    on('POST', '/api/v1/billing/templates/preview', () => [200, { templateCode: 'TPL-FRAGILE', totalPriceXaf: 1850, basePriceXaf: 800, distanceCostXaf: 480, weightCostXaf: 0, totalSurchargesXaf: 192, appliedSurcharges: [{ code: 'FRAGILE', labelFr: 'Colis fragile', amountXaf: 192, unit: '%' }], currency: 'XAF', aboveMinimumPrice: true, minimumPriceXaf: 500 }])
    const p = await s.previewTemplate('TPL-FRAGILE', { basePrice: '800' }, { distanceKm: 8, weightKg: 3, packageType: 'FRAGILE' })
    expect(last().body).toMatchObject({ templateCode: 'TPL-FRAGILE', ownerType: 'FREELANCER_ORG', customizedParameters: { basePrice: '800' }, distanceKm: 8, weightKg: 3, packageType: 'FRAGILE' })
    expect(p).toMatchObject({ totalPriceXaf: 1850, appliedSurcharges: [{ code: 'FRAGILE', amountXaf: 192 }] })
  })

  it('reconnaît le refus 422 d\'un modèle qui ne se chiffre pas seul', async () => {
    vi.resetModules()
    const s = await import('@/services/billingTemplatesService')
    on('POST', '/api/v1/billing/templates/preview', () => [422, { detail: 'Le modèle TPL-NET dépend d\'un réseau.' }])
    const err = await s.previewTemplate('TPL-NET', {}).catch((e) => e)
    expect(s.notApplicableReason(err)).toBe('Le modèle TPL-NET dépend d\'un réseau.')
    expect(s.notApplicableReason({ response: { status: 500 } })).toBeNull()
  })

  it('applique un modèle : propriétaire = utilisateur, aucun tenant dans le corps, politique créée en brouillon', async () => {
    vi.resetModules()
    const s = await import('@/services/billingTemplatesService')
    on('POST', '/api/v1/billing/templates/apply', () => [201, { createdPolicyId: 'POL1', templateCode: 'TPL-FRAGILE', policyName: 'Mon tarif', policyStatus: 'DRAFT', customTemplateSaved: true, message: 'ok' }])
    const r = await s.applyTemplate({ templateCode: 'TPL-FRAGILE', ownerActorId: 'U1', policyName: 'Mon tarif', customizedParameters: { basePrice: '700' }, saveAsCustomTemplate: true, customTemplateName: 'Perso' })
    expect(last().body).toMatchObject({ templateCode: 'TPL-FRAGILE', ownerActorId: 'U1', ownerType: 'FREELANCER_ORG', policyName: 'Mon tarif', saveAsCustomTemplate: true, customTemplateName: 'Perso' })
    expect(last().body).not.toHaveProperty('tenantId')
    expect(r).toMatchObject({ createdPolicyId: 'POL1', policyStatus: 'DRAFT', customTemplateSaved: true })
  })

  it('gère les modèles personnels (liste, enregistrement, renommage, suppression)', async () => {
    vi.resetModules()
    const s = await import('@/services/billingTemplatesService')
    const c = { id: 'C1', name: 'Perso', ownerActorId: 'U1', ownerType: 'FREELANCER_ORG', sourceTemplateCode: 'TPL-FRAGILE', customizedParameters: { basePrice: '700' } }
    on('GET', '/api/v1/billing/templates/custom', () => [200, [c]])
    on('POST', '/api/v1/billing/templates/custom', () => [201, c])
    on('PATCH', '/api/v1/billing/templates/custom/C1/rename', () => [200, { ...c, name: 'Nouveau' }])
    on('DELETE', '/api/v1/billing/templates/custom/C1', () => [204])
    expect((await s.listCustomTemplates('U1'))[0]).toMatchObject({ id: 'C1', customizedParameters: { basePrice: '700' } })
    expect(last().query.get('ownerActorId')).toBe('U1')
    await s.saveCustomTemplate({ ownerActorId: 'U1', name: 'Perso', sourceTemplateCode: 'TPL-FRAGILE', customizedParameters: { basePrice: '700' } })
    expect(last().body).not.toHaveProperty('tenantId')
    expect((await s.renameCustomTemplate('C1', 'U1', 'Nouveau')).name).toBe('Nouveau')
    expect(last().query.get('newName')).toBe('Nouveau')
    await s.deleteCustomTemplate('C1', 'U1')
    expect(last()).toMatchObject({ method: 'DELETE', path: '/api/v1/billing/templates/custom/C1' })
  })

  it('liste les politiques du propriétaire et change leur état', async () => {
    vi.resetModules()
    const s = await import('@/services/billingTemplatesService')
    const pol = { id: 'POL1', name: 'Mon tarif', status: 'DRAFT', isDefault: false, isFromTemplate: true, templateCode: 'TPL-FRAGILE', ownerActorId: 'U1', ownerType: 'FREELANCER_ORG' }
    on('GET', '/api/v1/billing/policies/owner/U1', () => [200, [pol]])
    on('PATCH', '/api/v1/billing/policies/POL1/activate', () => [200, { ...pol, status: 'ACTIVE' }])
    on('DELETE', '/api/v1/billing/policies/POL1', () => [204])
    expect((await s.listPoliciesOf('U1'))[0]).toMatchObject({ id: 'POL1', fromTemplate: true, templateCode: 'TPL-FRAGILE', status: 'DRAFT' })
    expect((await s.changePolicyStatus('POL1', 'activate')).status).toBe('ACTIVE')
    await s.deletePolicy('POL1')
    expect(last().method).toBe('DELETE')
  })
})

describe('dslService', () => {
  const rule = { id: 'R1', name: 'Lourd', conditionExpression: 'weight > 10', actionExpression: 'ADD_FIXED 500 XAF', priority: 5, active: true, policyId: 'POL1' }

  it('liste, crée (tenant du jeton dans le corps), active et supprime des règles', async () => {
    vi.resetModules()
    const s = await import('@/services/dslService')
    on('GET', '/api/v1/billing/dsl/policies/POL1/rules', () => [200, [rule]])
    on('POST', '/api/v1/billing/dsl/rules', (r) => [201, { ...rule, ...r.body }])
    on('PATCH', '/api/v1/billing/dsl/rules/R1/deactivate', () => [200, { ...rule, active: false }])
    on('DELETE', '/api/v1/billing/dsl/rules/R1', () => [204])
    expect((await s.listRules('POL1'))[0]).toMatchObject({ id: 'R1', priority: 5, active: true })
    await s.createRule({ name: 'Lourd', conditionExpression: 'weight > 10', actionExpression: 'ADD_FIXED 500 XAF', policyId: 'POL1' }, 'T1')
    expect(last().body).toMatchObject({ tenantId: 'T1', policyId: 'POL1' })
    expect((await s.setRuleActive('R1', false)).active).toBe(false)
    await s.deleteRule('R1')
    expect(last().method).toBe('DELETE')
  })

  it('valide une expression et évalue une politique', async () => {
    vi.resetModules()
    const s = await import('@/services/dslService')
    on('POST', '/api/v1/billing/dsl/validate', (r) => [200, r.body.expression === 'bad' ? { valid: false, errors: [{ message: 'Unexpected token' }] } : { valid: true, errors: [] }])
    on('POST', '/api/v1/billing/dsl/evaluate', () => [200, {
      basePrice: { amount: 500, currency: 'XAF' }, perKmTotal: { amount: 300, currency: 'XAF' }, perKgTotal: { amount: 0, currency: 'XAF' },
      surcharges: [{ amount: 100, currency: 'XAF' }], discounts: [], finalPrice: { amount: 900, currency: 'XAF' }, matchedRuleCount: 1,
      appliedRules: [{ ruleId: 'R1', ruleName: 'Lourd', priority: 5, delta: { amount: 100, currency: 'XAF' }, priceAfter: { amount: 900, currency: 'XAF' } }],
    }])
    expect(await s.validateExpression('weight > 1')).toEqual({ valid: true, errors: [] })
    expect((await s.validateExpression('bad')).errors[0].message).toBe('Unexpected token')
    const ev = await s.evaluatePolicy({ policyId: 'POL1', weightKg: 12, distanceKm: 6 }, 'T1')
    expect(last().body).toMatchObject({ tenantId: 'T1', policyId: 'POL1', weightKg: 12 })
    expect(ev).toMatchObject({ finalPrice: { amount: 900 }, matchedRuleCount: 1, appliedRules: [{ ruleName: 'Lourd', delta: { amount: 100 } }] })
  })
})

describe('invoiceService', () => {
  const money = (a: number) => ({ amount: a, currency: 'XAF' })
  const wire = {
    id: 'INV1', number: 'TNT-FACT-TNT-2026-000001', status: 'PAID', missionId: 'M1', clientId: 'U1',
    lines: [{ lineNumber: 1, description: 'Livraison', quantity: 1, unitPrice: money(5000), lineTotal: money(5000), taxRatePercent: 19.25, lineTax: money(962.5), type: 'DELIVERY_FEE' }],
    subtotalExTax: money(5000), totalTax: money(962.5), totalIncTax: money(5962.5), netAmount: money(5962.5),
    discounts: [{ description: 'Fidélité', discountType: 'PERCENT', value: 5, appliedAmount: money(250) }],
    surchargeLines: [{ surchargeCode: 'FRAGILE', labelFr: 'Colis fragile', amount: 200, unit: 'XAF' }],
    issuerOrgType: 'FREELANCER_ORG', issuerOrgId: 'D1', issuerTradeName: 'Jo Express', vatApplicable: true, isFromTemplate: true, appliedTemplateName: 'TPL-FRAGILE',
    issuedAt: '2026-11-01T10:00:00', paidAt: '2026-11-01T10:05:00', createdAt: '2026-11-01T10:00:00Z',
  }

  it('mappe une facture du Core (montants {amount,currency}, lignes, surcharges, modèle appliqué)', async () => {
    vi.resetModules()
    const s = await import('@/services/invoiceService')
    on('GET', '/api/v1/billing/invoices/mine', () => [200, [wire]])
    on('GET', '/api/v1/billing/invoices/issued/mine', () => [200, [wire]])
    const [inv] = await s.listMyInvoices()
    expect(inv).toMatchObject({ id: 'INV1', number: 'TNT-FACT-TNT-2026-000001', status: 'PAID', currency: 'XAF', subtotal: 5000, totalTax: 962.5, total: 5962.5, issuerTradeName: 'Jo Express', fromTemplate: true, appliedTemplateName: 'TPL-FRAGILE' })
    expect(inv.lines[0]).toMatchObject({ description: 'Livraison', quantity: 1, unitPrice: 5000, taxRate: 19.25, total: 5000 })
    expect(inv.discounts).toEqual([{ label: 'Fidélité', amount: 250 }])
    expect(inv.surcharges).toEqual([{ label: 'Colis fragile', amount: 200 }])
    expect(await s.listIssuedInvoices()).toHaveLength(1)
  })

  it('lit le PDF (chaîne brute ou JSON) et envoie annulation / avoir / paiement avec leur motif', async () => {
    vi.resetModules()
    const s = await import('@/services/invoiceService')
    on('GET', '/api/v1/billing/invoices/INV1/pdf', () => [200, 'https://files.test/inv1.pdf'])
    on('GET', '/api/v1/billing/invoices/INV2/pdf', () => [200, '"https://files.test/inv2.pdf"', { 'content-type': 'application/json' }])
    on('POST', '/api/v1/billing/invoices/INV1/cancel', () => [200, { ...wire, status: 'CANCELLED', cancellationReason: 'doublon' }])
    on('POST', '/api/v1/billing/invoices/INV1/credit-note', () => [201])
    on('POST', '/api/v1/billing/invoices/INV1/mark-paid', () => [200, wire])
    expect(await s.getInvoicePdfUrl('INV1')).toBe('https://files.test/inv1.pdf')
    expect(await s.getInvoicePdfUrl('INV2')).toBe('https://files.test/inv2.pdf')
    expect((await s.cancelInvoice('INV1', 'doublon')).cancellationReason).toBe('doublon')
    expect(last().query.get('reason')).toBe('doublon')
    await s.issueCreditNote('INV1', 'retour')
    expect(last().query.get('reason')).toBe('retour')
    await s.markInvoicePaid('INV1', 'PAY-9')
    expect(last().query.get('paymentRef')).toBe('PAY-9')
  })

  it('remonte le 403 du Core tel quel pour une facture qui n\'est pas à l\'appelant', async () => {
    vi.resetModules()
    const s = await import('@/services/invoiceService')
    on('GET', '/api/v1/billing/invoices/OTHER', () => [403, { detail: 'forbidden' }])
    const err = await s.getInvoice('OTHER').catch((e) => e)
    expect(err.response.status).toBe(403)
  })
})

describe('reportService', () => {
  const m = (a: number) => ({ amount: a, currency: 'XAF' })

  it('transmet la période et mappe le rapport de revenus', async () => {
    vi.resetModules()
    const s = await import('@/services/reportService')
    on('GET', '/api/v1/billing/reports/revenue', () => [200, { totalInvoicesGenerated: 10, totalInvoicesPaid: 7, totalInvoicesCancelled: 1, totalInvoicesOverdue: 2, grossRevenue: m(100000), collectedRevenue: m(70000), cancelledRevenue: m(5000), overdueRevenue: m(20000), totalTaxCollected: m(11000), netRevenue: m(89000), collectionRatePercent: 70, countryBreakdowns: [{ countryCode: 'CM', invoiceCount: 10, revenue: m(100000), taxAmount: m(11000) }] }])
    const r = await s.getRevenueReport({ from: '2026-11-01', to: '2026-11-30' })
    expect(last().query.get('from')).toBe('2026-11-01')
    expect(last().query.get('to')).toBe('2026-11-30')
    expect(last().query.has('tenantId')).toBe(false)
    expect(r).toMatchObject({ totalInvoicesPaid: 7, collectedRevenue: { amount: 70000 }, collectionRatePercent: 70, countries: [{ countryCode: 'CM', invoiceCount: 10 }] })
  })

  it('rapport d\'un livreur : son identifiant dans le chemin, jamais de tenant en paramètre', async () => {
    vi.resetModules()
    const s = await import('@/services/reportService')
    on('GET', '/api/v1/billing/reports/freelancer-org/U1', () => [200, { totalDeliveries: 4, completedDeliveries: 3, cancelledDeliveries: 1, totalRevenue: m(20000), platformCommission: m(500), netRevenue: m(19500), orgFinalRevenue: m(19500), templatesApplied: 2, totalSurchargesCollected: m(1000) }])
    const r = await s.getIssuerReport('U1', { from: '2026-11-01', to: '2026-11-30' })
    expect(last().query.has('tenantId')).toBe(false)
    expect(r).toMatchObject({ totalDeliveries: 4, completedDeliveries: 3, finalRevenue: { amount: 19500 }, templatesApplied: 2 })
  })

  it('analyse des majorations et usage des modèles', async () => {
    vi.resetModules()
    const s = await import('@/services/reportService')
    on('GET', '/api/v1/billing/reports/surcharge-analytics', () => [200, { totalSurchargeRevenue: m(3000), totalSurchargesTriggered: 6, totalDeliveriesWithSurcharge: 4, averageSurchargePerDelivery: 750, surchargeBreakdowns: [{ surchargeCode: 'FRAGILE', labelFr: 'Fragile', timesTriggered: 4, totalAmount: m(2000), triggerRate: 100 }] }])
    on('GET', '/api/v1/billing/reports/template-usage', () => [200, { templateCode: 'TPL-FRAGILE', totalPoliciesCreated: 3, totalDeliveriesBilled: 9, totalRevenue: m(40000), averageRevenuePerDelivery: 4444, actorBreakdowns: [{ actorId: 'U1', actorOrgType: 'FREELANCER_ORG', deliveriesBilled: 9, revenueGenerated: m(40000) }] }])
    const sa = await s.getSurchargeAnalytics('U1', 'FREELANCER_ORG', { from: '2026-11-01', to: '2026-11-30' })
    expect(last().query.get('ownerOrgId')).toBe('U1')
    expect(last().query.get('ownerOrgType')).toBe('FREELANCER_ORG')
    expect(sa.breakdown[0]).toMatchObject({ surchargeCode: 'FRAGILE', timesTriggered: 4, totalAmount: { amount: 2000 } })
    const tu = await s.getTemplateUsage({ from: '2026-11-01', to: '2026-11-30' }, 'TPL-FRAGILE')
    expect(last().query.get('templateCode')).toBe('TPL-FRAGILE')
    expect(tu).toMatchObject({ totalDeliveriesBilled: 9, actors: [{ actorId: 'U1', deliveriesBilled: 9 }] })
  })

  it('commissions, marges et KPI', async () => {
    vi.resetModules()
    const s = await import('@/services/reportService')
    on('GET', '/api/v1/billing/reports/commissions', () => [200, { totalDeliveries: 5, totalCommissionsEarned: m(1000), totalCommissionsPaid: m(600), totalCommissionsPending: m(400), averageCommissionRate: 2.5, actorBreakdowns: [{ actorId: 'A', actorName: 'Agence', actorType: 'AGENCY', deliveryCount: 5, commissionAmount: m(1000), commissionRate: 2.5 }] }])
    on('GET', '/api/v1/billing/reports/margins', () => [200, { totalRevenue: m(1000), totalCosts: m(400), grossMargin: m(600), grossMarginPercent: 60, totalPlatformFees: m(25), netMargin: m(575), netMarginPercent: 57.5, serviceBreakdowns: [{ serviceType: 'EXPRESS', deliveryCount: 2, revenue: m(1000), cost: m(400), margin: m(600), marginPercent: 60 }] }])
    on('GET', '/api/v1/billing/reports/kpi', () => [200, { openInvoicesCount: 3, overdueInvoicesCount: 1, paidInvoicesToday: 2, generatedInvoicesToday: 4, outstandingAmount: m(9000), collectedToday: m(3000), generatedToday: m(6000), dayCollectionRate: 50, monthToDateCollectionRate: 65, averageInvoiceValue: m(2500), averageDaysToPay: 3, snapshotAt: '2026-11-10T10:00:00Z' }])
    const p = { from: '2026-11-01', to: '2026-11-30' }
    expect((await s.getCommissionReport(p)).actors[0]).toMatchObject({ actorName: 'Agence', commissionAmount: { amount: 1000 } })
    expect((await s.getMarginReport(p)).services[0]).toMatchObject({ serviceType: 'EXPRESS', marginPercent: 60 })
    expect(await s.getKpiSnapshot()).toMatchObject({ openInvoicesCount: 3, monthToDateCollectionRate: 65, averageDaysToPay: 3 })
  })

  it('exporte un CSV avec le nom de fichier fourni par le Core', async () => {
    vi.resetModules()
    const s = await import('@/services/reportService')
    on('GET', '/api/v1/billing/reports/revenue/export/csv', () => [200, 'a;b\n1;2\n', { 'content-type': 'text/csv', 'content-disposition': 'attachment; filename="revenue-2026-11-01-2026-11-30.csv"' }])
    const f = await s.exportCsv('revenue', { from: '2026-11-01', to: '2026-11-30' })
    expect(f).toEqual({ filename: 'revenue-2026-11-01-2026-11-30.csv', content: 'a;b\n1;2\n' })
  })

  it('currentMonth couvre le mois en heure locale', async () => {
    vi.resetModules()
    const s = await import('@/services/reportService')
    expect(s.currentMonth(new Date(2026, 10, 10))).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(s.currentMonth(new Date(2028, 1, 5))).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
})
