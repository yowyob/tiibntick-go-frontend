import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { createHash } from 'node:crypto'
import { NextRequest } from 'next/server'

// getServerTranslator lit les cookies de la requête Next : hors requête, on le remplace.
vi.mock('@/lib/i18n/server', () => ({ getServerTranslator: async () => (key: string) => key }))

/** Faux Kernel + faux Core dans un seul serveur : on enregistre ce qu'ils reçoivent. */
let server: http.Server
let base = ''
let seen: { method: string; url: string; headers: http.IncomingHttpHeaders; body: string }[] = []
let tokenResponse: { status: number; body: unknown } = { status: 200, body: {} }

const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`
const ACCESS = jwt({ sub: 'u-1', tid: 'tenant-1', exp: 4102444800, authorities: ['ROLE_CLIENT'] })

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      seen.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body })
      const json = (status: number, payload: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify(payload))
      }
      if (req.url === '/oauth2/token') return json(tokenResponse.status, tokenResponse.body)
      if (req.url === '/api/users/me') return json(200, { data: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.org', phoneNumber: '+237600000000' } })
      if (req.url === '/api/auth/refresh') return json(200, { data: { accessToken: 'new-access', refreshToken: 'new-refresh', expiresInSeconds: 900 } })
      if (req.url === '/api/auth/logout') return json(200, { data: { revoked: true } })
      if (req.url === '/api/v1/clients' && req.method === 'POST') return json(200, { data: { id: 'client-1', actorId: 'actor-1', tenantId: 'tenant-1', identity: { displayName: 'Ada Lovelace' } } })
      if (req.url === '/api/v1/clients/me') return json(200, { data: { id: 'client-1', actorId: 'actor-1', tenantId: 'tenant-1', identity: { displayName: 'Ada Lovelace' } } })
      if (req.url === '/api/v1/freelancers/me') return json(404, {})
      json(404, {})
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => server.close(() => r())))

beforeEach(() => {
  seen = []
  vi.resetModules()
  process.env.YOWAUTH_URL = 'https://auth-dev.example'
  process.env.KERNEL_BASE_URL = base
  process.env.KERNEL_CLIENT_ID = 'go-kernel-client'
  process.env.KERNEL_CLIENT_API_KEY = 'secret+with/specials='
  process.env.YOWAUTH_REDIRECT_URI = 'https://go.example/auth/callback'
  process.env.TNT_CORE_URL = base
  tokenResponse = {
    status: 200,
    body: { access_token: ACCESS, refresh_token: 'r-1', expires_in: 900, refresh_expires_in: 1209600, tenant_id: 'tenant-1', organization_id: 'org-1', user_id: 'u-1' },
  }
})

const cookieOf = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0]

async function start(query = '') {
  const { GET } = await import('@/app/api/auth/sso/start/route')
  return GET(new NextRequest(`https://go.example/api/auth/sso/start${query}`))
}

describe('SSO : départ', () => {
  it('redirige vers One ID avec PKCE S256, state et adresse déclarée, et pose un cookie HttpOnly Lax', async () => {
    const res = await start('?prompt=create&role=freelancer&next=/freelancer')
    expect(res.status).toBe(307)
    const url = new URL(res.headers.get('location')!)
    expect(url.origin + url.pathname).toBe('https://auth-dev.example/authorize')
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('client_id')).toBe('go-kernel-client')
    expect(url.searchParams.get('redirect_uri')).toBe('https://go.example/auth/callback')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('prompt')).toBe('create')
    expect(url.searchParams.get('state')!.length).toBeGreaterThan(20)
    const cookie = res.headers.get('set-cookie')!
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=lax/i)
    expect(cookie).toMatch(/Secure/i)
    // le secret du client ne sort jamais dans la redirection
    expect(res.headers.get('location')).not.toContain('secret')
  })

  it("sans configuration complète : redirection relative vers /login, rien vers One ID", async () => {
    delete process.env.KERNEL_CLIENT_API_KEY
    const res = await start()
    expect(res.headers.get('location')).toBe('/login?erreur=sso-indisponible')
  })

  it("n'accepte que des chemins relatifs de l'application pour `next`", async () => {
    const { safeNext } = await import('@/lib/server/sso/config')
    expect(safeNext('/freelancer')).toBe('/freelancer')
    expect(safeNext('https://evil.example')).toBeUndefined()
    expect(safeNext('//evil.example')).toBeUndefined()
    expect(safeNext('/api/auth/logout')).toBeUndefined()
    expect(safeNext('/auth/callback')).toBeUndefined()
  })
})

describe('SSO : retour et session', () => {
  async function callback(cookie: string, state: string, code = 'code-1') {
    const { POST } = await import('@/app/api/auth/sso/callback/route')
    return POST(new NextRequest('https://go.example/api/auth/sso/callback', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ code, state }) }))
  }

  it("échange le code (client_secret_post + verifier PKCE), ouvre une session `via: sso` et rattache le profil", async () => {
    const started = await start('?role=client&next=/user')
    const state = new URL(started.headers.get('location')!).searchParams.get('state')!
    const challenge = new URL(started.headers.get('location')!).searchParams.get('code_challenge')!
    const res = await callback(cookieOf(started), state)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.session).toMatchObject({ token: ACCESS, refreshToken: 'r-1', via: 'sso', id: 'u-1', tenantId: 'tenant-1', organizationId: 'org-1', firstName: 'Ada', email: 'ada@example.org' })
    expect(data.session.clientId).toBe('client-1')
    expect(data.next).toBe('/user')
    // le cookie du parcours est supprimé
    expect(res.headers.get('set-cookie')).toMatch(/tnt_go_sso=;/)

    const exchange = seen.find((s) => s.url === '/oauth2/token')!
    const form = new URLSearchParams(exchange.body)
    expect(form.get('grant_type')).toBe('authorization_code')
    expect(form.get('client_id')).toBe('go-kernel-client')
    expect(form.get('client_secret')).toBe('secret+with/specials=')
    expect(form.get('redirect_uri')).toBe('https://go.example/auth/callback')
    // le vérificateur envoyé correspond bien au défi du départ (S256)
    expect(createHash('sha256').update(form.get('code_verifier')!, 'ascii').digest('base64url')).toBe(challenge)
  })

  it('refuse un state qui ne correspond pas (anti-falsification) sans appeler le Kernel', async () => {
    const started = await start()
    const res = await callback(cookieOf(started), 'autre-state')
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('invalid_state')
    expect(seen.some((s) => s.url === '/oauth2/token')).toBe(false)
  })

  it('sans cookie du parcours : login_expired', async () => {
    const res = await callback('', 'x')
    expect((await res.json()).error).toBe('login_expired')
  })

  it("remonte invalid_grant du Kernel (code expiré ou déjà utilisé)", async () => {
    tokenResponse = { status: 400, body: { error: 'invalid_grant' } }
    const started = await start()
    const state = new URL(started.headers.get('location')!).searchParams.get('state')!
    const res = await callback(cookieOf(started), state)
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('invalid_grant')
  })
})

describe('SSO : session ouverte par One ID', () => {
  it('se rafraîchit auprès du Kernel avec le client de ce front, pas par la passerelle du Core', async () => {
    const { POST } = await import('@/app/api/auth/refresh/route')
    const res = await POST(new NextRequest('https://go.example/api/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: 'r-1', via: 'sso' }) }))
    expect(res.status).toBe(200)
    expect((await res.json()).accessToken).toBe('new-access')
    const call = seen.find((s) => s.url === '/api/auth/refresh')!
    expect(call.headers['x-client-id']).toBe('go-kernel-client')
    expect(call.headers['x-api-key']).toBe('secret+with/specials=')
  })

  it("se déconnecte au Kernel puis donne l'adresse de fermeture de la session One ID", async () => {
    const { POST } = await import('@/app/api/auth/logout/route')
    const res = await POST(new NextRequest('https://go.example/api/auth/logout', { method: 'POST', headers: { authorization: 'Bearer a-1' }, body: JSON.stringify({ refreshToken: 'r-1', via: 'sso' }) }))
    const data = await res.json()
    expect(data.revoked).toBe(true)
    expect(seen.find((s) => s.url === '/api/auth/logout')!.headers.authorization).toBe('Bearer a-1')
    const portal = new URL(data.redirect)
    expect(portal.origin + portal.pathname).toBe('https://auth-dev.example/logout')
    expect(portal.searchParams.get('post_logout_redirect_uri')).toBe('https://go.example/')
  })

  it("statut : activé seulement quand les cinq variables sont posées, sans exposer de valeur", async () => {
    const { GET } = await import('@/app/api/auth/sso/status/route')
    expect(await (await GET()).json()).toEqual({ enabled: true })
    delete process.env.YOWAUTH_REDIRECT_URI
    vi.resetModules()
    const again = await import('@/app/api/auth/sso/status/route')
    expect(await (await again.GET()).json()).toEqual({ enabled: false })
  })
})

describe('SSO : organisation et agence', () => {
  const ORG = '11111111-2222-4333-8444-555555555555'
  const AGENCY = '66666666-7777-4888-8999-000000000000'
  const TENANT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  const SWITCHED = jwt({ sub: 'u-2', tid: TENANT, exp: 4102444800, authorities: ['ROLE_CLIENT'] })

  /** Le faux Kernel ci-dessus ne connaît pas le changement de contexte : on intercepte ces deux routes. */
  function fakeContexts(answer: (url: string, init?: RequestInit) => Response | undefined) {
    const real = globalThis.fetch
    const calls: { url: string; init?: RequestInit }[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input)
      calls.push({ url, init })
      const mine = answer(url, init)
      return mine ? Promise.resolve(mine) : real(input, init)
    })
    return calls
  }
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  const switchRequest = (body: unknown) =>
    new NextRequest('https://go.example/api/auth/sso/contexts', { method: 'POST', headers: { authorization: 'Bearer a-1', 'content-type': 'application/json' }, body: JSON.stringify(body) })
  afterEach(() => vi.restoreAllMocks())

  it('le départ transmet l’organisation, l’agence et select_account, et ignore le reste', async () => {
    const ok = new URL((await start(`?prompt=select_account&organization_id=${ORG}&agency_id=${AGENCY}`)).headers.get('location')!)
    expect(ok.searchParams.get('prompt')).toBe('select_account')
    expect(ok.searchParams.get('organization_id')).toBe(ORG)
    expect(ok.searchParams.get('agency_id')).toBe(AGENCY)
    const bad = new URL((await start('?prompt=none&organization_id=x&agency_id=1%20OR%201')).headers.get('location')!)
    expect([...bad.searchParams.keys()]).not.toEqual(expect.arrayContaining(['prompt', 'organization_id', 'agency_id']))
  })

  it('« changer de compte » : prompt=login est transmis au portail, qui redemande la connexion et montre les comptes connus', async () => {
    const res = await start('?prompt=login')
    const url = new URL(res.headers.get('location')!)
    expect(url.searchParams.get('prompt')).toBe('login')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256') // un parcours complet : PKCE et state neufs
    expect(cookieOf(res)).toContain('tnt_go_sso=')
  })

  it('garde l’agence rendue par le Kernel dans la session', async () => {
    tokenResponse = { status: 200, body: { access_token: ACCESS, refresh_token: 'r-1', expires_in: 900, tenant_id: 'tenant-1', organization_id: 'org-1', agency_id: 'agency-1', user_id: 'u-1' } }
    const started = await start()
    const state = new URL(started.headers.get('location')!).searchParams.get('state')!
    const { POST } = await import('@/app/api/auth/sso/callback/route')
    const res = await POST(new NextRequest('https://go.example/api/auth/sso/callback', { method: 'POST', headers: { cookie: cookieOf(started), 'content-type': 'application/json' }, body: JSON.stringify({ code: 'c', state }) }))
    expect((await res.json()).session.agencyId).toBe('agency-1')
  })

  it('change de contexte avec le jeton de la personne et la clé de ce front, et rend une nouvelle session', async () => {
    const calls = fakeContexts((url) =>
      url.endsWith('/api/auth/switch-context')
        ? reply(200, { data: { selectedTenantId: TENANT, selectedOrganizationId: ORG, selectedAgencyId: AGENCY, session: { accessToken: SWITCHED, refreshToken: 'r-2', expiresInSeconds: 900 } } })
        : undefined,
    )
    const { POST } = await import('@/app/api/auth/sso/contexts/route')
    const res = await POST(switchRequest({ tenantId: TENANT, organizationId: ORG, agencyId: AGENCY }))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.session).toMatchObject({ token: SWITCHED, refreshToken: 'r-2', via: 'sso', id: 'u-2', tenantId: TENANT, organizationId: ORG, agencyId: AGENCY, clientId: 'client-1' })
    const sent = calls.find((c) => c.url.endsWith('/api/auth/switch-context'))!
    expect(sent.init?.headers).toMatchObject({ Authorization: 'Bearer a-1', 'X-Client-Id': 'go-kernel-client' })
    expect(JSON.parse(String(sent.init?.body))).toEqual({ tenantId: TENANT, organizationId: ORG, agencyId: AGENCY })
  })

  it('second facteur exigé : renvoie vers le portail ; refus du Kernel : son message', async () => {
    let status = 202
    fakeContexts((url) =>
      url.endsWith('/api/auth/switch-context')
        ? status === 202
          ? reply(202, { data: { nextStep: 'CONFIRM_MFA', mfaToken: 'm' } })
          : reply(403, { errorCode: 'AGENCY_NOT_AVAILABLE', message: 'Agence non accessible.' })
        : undefined,
    )
    const { POST } = await import('@/app/api/auth/sso/contexts/route')
    expect((await (await POST(switchRequest({ tenantId: TENANT, organizationId: ORG }))).json()).next).toBe(`/api/auth/sso/start?prompt=select_account&organization_id=${ORG}`)
    status = 403
    const refused = await POST(switchRequest({ tenantId: TENANT, organizationId: ORG }))
    expect(refused.status).toBe(403)
    expect(await refused.json()).toMatchObject({ error: 'AGENCY_NOT_AVAILABLE', message: 'Agence non accessible.' })
  })

  it('sans jeton ou sans espace valide : rien n’est envoyé au Kernel ; Kernel ancien : unsupported', async () => {
    const calls = fakeContexts((url) => (url.endsWith('/api/auth/me/contexts') ? reply(404, {}) : undefined))
    const { GET, POST } = await import('@/app/api/auth/sso/contexts/route')
    expect((await GET(new NextRequest('https://go.example/api/auth/sso/contexts'))).status).toBe(401)
    expect((await POST(switchRequest({ tenantId: 'x' }))).status).toBe(400)
    expect(calls).toHaveLength(0)
    const old = await GET(new NextRequest('https://go.example/api/auth/sso/contexts', { headers: { authorization: 'Bearer a-1' } }))
    expect(await old.json()).toEqual({ contexts: [], unsupported: true })
  })

  it('lanceur : départ SSO avec le contexte, environnement du portail, administration pour les seuls administrateurs', async () => {
    process.env.YOWAUTH_URL = 'https://auth.example'
    const { appLinks } = await import('@/lib/server/sso/apps')
    const links = Object.fromEntries(appLinks({ organizationId: ORG, agencyId: AGENCY, ssoSession: true }).map((a) => [a.id, a.href]))
    expect(links.stockman).toBe(`https://stockman.yowyob.com/api/auth/sso/start?organization_id=${ORG}&agency_id=${AGENCY}`)
    expect(links.agency).toBe('https://tiibntick-agency.yowyob.com/')
    expect(links.account).toBe('https://auth.example/')
    expect(links.admin).toBeUndefined()
    expect(appLinks({ admin: true, ssoSession: true }).find((a) => a.id === 'admin')!.href).toBe('https://tiibntick.yowyob.com/api/auth/sso/start')
    // Portail de développement : les applications qui ont une jumelle -dev pointent dessus.
    process.env.YOWAUTH_URL = 'https://auth-dev.yowyob.com'
    expect(appLinks({ ssoSession: true }).find((a) => a.id === 'fabric')!.href).toBe('https://fabric-dev.yowyob.com/api/auth/sso/start')
    // Session ouverte par formulaire : de simples liens.
    expect(appLinks({}).find((a) => a.id === 'ksm')!.href).toBe('https://ksm-dev.yowyob.com/')
  })
})
