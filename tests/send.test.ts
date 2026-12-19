import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { emptyDraft, type SendDraft } from '@/lib/send/model'
import { isValidPhone, normalizePhone, toAddressDTO, validateAll, validateParcel, validateSender } from '@/lib/send/payload'

/* ───────────── Logique pure ───────────── */

describe('téléphone', () => {
  it('met au format international selon le pays', () => {
    expect(normalizePhone('6 77 12 34 56', 'cameroun')).toBe('+237677123456')
    expect(normalizePhone('0677123456', 'cameroun')).toBe('+237677123456')
    expect(normalizePhone('+241 07 12 34 56', 'cameroun')).toBe('+241071234 56'.replace(' ', ''))
    expect(normalizePhone('00237677123456', 'gabon')).toBe('+237677123456')
    expect(normalizePhone('', 'cameroun')).toBe('')
  })
  it('refuse un numéro trop court ou avec des lettres', () => {
    expect(isValidPhone('+237677123456')).toBe(true)
    expect(isValidPhone('+2376')).toBe(false)
    expect(isValidPhone('677123456')).toBe(false)
  })
})

describe('validation', () => {
  const filled = (): SendDraft => {
    const d = emptyDraft()
    d.mode = 'go'
    d.sender = { ...d.sender, firstName: 'Ada', lastName: 'Lovelace', phone: '677123456', place: { ...d.sender.place, street: 'Rue 1.234' } }
    d.recipient = { ...d.recipient, firstName: 'Bob', lastName: 'Kamga', phone: '699000111', place: { ...d.recipient.place, street: 'Carrefour Bastos' } }
    d.parcel = { ...d.parcel, designation: 'Ordinateur', weightKg: '2,5' }
    return d
  }
  it('un brouillon complet est valide', () => expect(validateAll(filled())).toEqual({}))
  it('signale chaque champ manquant, par nom', () => {
    const e = validateAll(emptyDraft())
    expect(e).toMatchObject({ mode: 'required', 'sender.firstName': 'required', 'recipient.phone': 'required', 'parcel.designation': 'required', 'parcel.weightKg': 'required' })
  })
  it("accepte la virgule décimale et refuse un poids nul ou négatif", () => {
    const d = filled()
    d.parcel.weightKg = '0'
    expect(validateParcel(d)['parcel.weightKg']).toBe('positive')
    d.parcel.weightKg = '1,5'
    expect(validateParcel(d)).toEqual({})
  })
  it("l'e-mail est facultatif mais doit être valide s'il est saisi", () => {
    const d = filled()
    d.sender.email = 'pas-un-mail'
    expect(validateSender(d)['sender.email']).toBe('email')
    d.sender.email = ''
    expect(validateSender(d)).toEqual({})
  })
})

describe('adresse au format du Core', () => {
  it("imbrique l'adresse dans `address` (le Core ignore une adresse à plat) avec le nom lisible du pays et de la région", () => {
    const d = emptyDraft()
    const dto = toAddressDTO({ ...d.sender.place, street: 'Rue 1', district: 'Bastos', landmark: 'Face pharmacie', latitude: 3.87, longitude: 11.52 }, 'PRIMARY')
    expect(dto).toEqual({
      type: 'PRIMARY',
      address: { street: 'Rue 1', landmark: 'Face pharmacie', quarter: 'Bastos', city: 'Yaoundé', region: 'Centre', country: 'Cameroun', coordinates: { latitude: 3.87, longitude: 11.52 } },
    })
    expect(Object.keys(dto)).not.toContain('street')
  })
  it('omet les coordonnées absentes ou nulles (0,0) au lieu d\'envoyer un faux point', () => {
    const d = emptyDraft()
    expect(toAddressDTO(d.sender.place, 'SECONDARY').address).not.toHaveProperty('coordinates')
    expect(toAddressDTO({ ...d.sender.place, latitude: 0, longitude: 0 }, 'SECONDARY').address).not.toHaveProperty('coordinates')
  })
})

/* ───────────── Envoi contre un faux Core ───────────── */

type Seen = { method: string; url: string; body: any }
let server: http.Server
let seen: Seen[] = []
let announcementReads = 0
let core: { createAnnouncement: any; createNeed: any; announcementAfter: number; price: any } = { createAnnouncement: {}, createNeed: {}, announcementAfter: 0, price: {} }

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : undefined
      seen.push({ method: req.method ?? '', url: req.url ?? '', body })
      const json = (code: number, b?: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(b === undefined ? '' : JSON.stringify(b)) }
      if (req.method === 'POST' && req.url === '/api/announcements') return json(201, core.createAnnouncement)
      if (req.method === 'POST' && req.url === '/api/delivery-needs') return json(201, core.createNeed)
      if (req.method === 'GET' && req.url === '/api/announcements/A-1') {
        announcementReads++
        return json(200, { id: 'A-1', trackingCode: announcementReads >= core.announcementAfter ? 'TNT-4821' : null })
      }
      if (req.method === 'GET' && req.url === '/api/announcements/A-1/platform-price') return core.price ? json(200, core.price) : json(404)
      json(404)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.TNT_CORE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))
beforeEach(() => {
  seen = []
  announcementReads = 0
  core = { createAnnouncement: { id: 'A-1', trackingCode: 'TNT-4821' }, createNeed: { id: 'N-1', announcementId: 'A-1', status: 'PENDING' }, announcementAfter: 1, price: { totalPrice: 2500, currency: 'XAF', vehicleType: 'MOTORBIKE' } }
})

function draft(mode: 'go' | 'freelancer'): SendDraft {
  const d = emptyDraft()
  d.mode = mode
  d.sender = { firstName: 'Ada', lastName: 'Lovelace', phone: '677123456', email: 'ada@example.org', place: { ...d.sender.place, street: 'Rue 1', latitude: 3.87, longitude: 11.52 } }
  d.recipient = { firstName: 'Bob', lastName: 'Kamga', phone: '699000111', email: '', place: { ...d.recipient.place, city: 'Douala', region: 'littoral', street: 'Akwa' } }
  d.parcel = { ...d.parcel, designation: 'Ordinateur', weightKg: '2,5', fragile: true, vehicles: ['MOTORBIKE'] }
  return d
}
const ctx = { clientId: 'C-1', title: 'Envoi de Ordinateur', description: 'Ordinateur', route: { distanceKm: 12.4, durationMinutes: 31.6 } }

describe('envoi — mode Freelancer (devis)', () => {
  it("publie une demande de devis conforme au contrat et rend le code de suivi du Core", async () => {
    vi.resetModules()
    const { submitParcel } = await import('@/lib/send/submit')
    const r = await submitParcel(draft('freelancer'), ctx)
    expect(r).toMatchObject({ mode: 'freelancer', announcementId: 'A-1', trackingCode: 'TNT-4821' })
    const post = seen.find((s) => s.method === 'POST' && s.url === '/api/announcements')!
    expect(post.body).not.toHaveProperty('clientId')
    expect(post.body).toMatchObject({
      pricingMode: 'QUOTE_REQUEST', title: 'Envoi de Ordinateur', paymentMethod: 'cash', requiredVehicleType: 'MOTORBIKE',
      recipientPhone: '+237699000111', shipperPhone: '+237677123456', distance: 12.4, duration: 32,
    })
    expect(post.body.pickupAddress).toEqual({ type: 'PRIMARY', address: { street: 'Rue 1', city: 'Yaoundé', region: 'Centre', country: 'Cameroun', coordinates: { latitude: 3.87, longitude: 11.52 } } })
    expect(post.body.deliveryAddress.address).toMatchObject({ city: 'Douala', region: 'Littoral' })
    expect(post.body.packet).toMatchObject({ designation: 'Ordinateur', weight: 2.5, fragile: true, isPerishable: false })
    expect(post.body).not.toHaveProperty('platform')
    expect(seen.filter((s) => s.method === 'POST')).toHaveLength(1)
  })

  it("relit l'annonce quand la création n'a pas encore le code, puis le rend", async () => {
    core.createAnnouncement = { id: 'A-1' }
    core.announcementAfter = 2
    vi.resetModules()
    const { resolveTrackingCode } = await import('@/lib/send/submit')
    const { getAnnouncementById } = await import('@/services/announcementService')
    expect(await resolveTrackingCode('A-1', undefined, { waitMs: 1, fetchAnnouncement: getAnnouncementById })).toBe('TNT-4821')
    expect(announcementReads).toBe(2)
  })

  it("n'invente JAMAIS de code quand le Core n'en donne pas", async () => {
    core.createAnnouncement = { id: 'A-1' }
    core.announcementAfter = 99
    vi.resetModules()
    const { submitParcel, resolveTrackingCode } = await import('@/lib/send/submit')
    const { getAnnouncementById } = await import('@/services/announcementService')
    expect(await resolveTrackingCode('A-1', undefined, { tries: 2, waitMs: 1, fetchAnnouncement: getAnnouncementById })).toBeUndefined()
    // l'annonce est créée : on ne transforme pas ce manque en échec d'envoi
    const r = await submitParcel(draft('freelancer'), { ...ctx })
    expect(r.announcementId).toBe('A-1')
    expect(r.trackingCode).toBeUndefined()
  })
})

describe('envoi — mode Go (prix fixe)', () => {
  it("crée le besoin, lit le code de suivi de l'annonce publiée et le prix de la grille", async () => {
    vi.resetModules()
    const { submitParcel } = await import('@/lib/send/submit')
    const r = await submitParcel(draft('go'), ctx)
    expect(r).toMatchObject({ mode: 'go', needId: 'N-1', announcementId: 'A-1', trackingCode: 'TNT-4821', price: { totalPrice: 2500, currency: 'XAF' } })
    const post = seen.find((s) => s.url === '/api/delivery-needs')!
    expect(post.body).toMatchObject({ title: 'Envoi de Ordinateur', senderPhone: '+237677123456', recipientPhone: '+237699000111', requiredVehicleType: 'MOTORBIKE', distance: 12.4 })
    expect(post.body.pickupAddress.address.city).toBe('Yaoundé')
    expect(post.body).not.toHaveProperty('amount')
    expect(seen.some((s) => s.url === '/api/announcements' && s.method === 'POST')).toBe(false)
  })
  it("fonctionne sans prix de grille (l'écran ne montre alors aucun prix)", async () => {
    core.price = null
    vi.resetModules()
    const { submitParcel } = await import('@/lib/send/submit')
    const r = await submitParcel(draft('go'), ctx)
    expect(r.price).toBeNull()
    expect(r.trackingCode).toBe('TNT-4821')
  })
})

describe('garde-fous', () => {
  it("n'envoie rien sans profil client (jamais d'identifiant factice)", async () => {
    vi.resetModules()
    const { submitParcel, SendBlocked } = await import('@/lib/send/submit')
    await expect(submitParcel(draft('freelancer'), { ...ctx, clientId: undefined })).rejects.toBeInstanceOf(SendBlocked)
    expect(seen).toHaveLength(0)
  })
  it("n'envoie rien sans mode choisi", async () => {
    vi.resetModules()
    const { submitParcel, SendBlocked } = await import('@/lib/send/submit')
    const d = draft('go'); d.mode = null
    await expect(submitParcel(d, ctx)).rejects.toBeInstanceOf(SendBlocked)
    expect(seen).toHaveLength(0)
  })
})
