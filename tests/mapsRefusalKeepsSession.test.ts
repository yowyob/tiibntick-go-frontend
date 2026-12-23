import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Un refus du service cartographique (401 « Service cartographique : CLIENT_CREDENTIALS_REQUIRED ») ne doit pas renvoyer
 * la personne à la page de connexion : sa session TiiBnTick est valable, seule la carte est indisponible.
 */
describe('401 du service cartographique', () => {
  const store = new Map<string, string>()
  const location = { pathname: '/freelancer', href: '/freelancer' }

  beforeEach(() => {
    store.clear()
    store.set('token', 'jeton-valide')
    store.set('user', JSON.stringify({ tenantId: 't1' }))
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    })
    vi.stubGlobal('window', { location, __tntRefreshAccessToken: vi.fn(async () => null) })
    location.href = '/freelancer'
  })
  afterEach(() => vi.unstubAllGlobals())

  async function call(url: string, body: unknown) {
    vi.resetModules()
    const { default: api } = await import('@/lib/axios')
    const adapter = async (config: any) => {
      const error: any = new Error('Request failed with status code 401')
      error.config = config
      error.response = { status: 401, data: body, config, headers: {} }
      error.isAxiosError = true
      throw error
    }
    return api.get(url, { adapter }).then(() => null, (e) => e)
  }

  it('garde la session quand le Core relaie le refus de la carte', async () => {
    const err = await call('/api/v1/gofp/maps/route', { status: 401, message: 'Service cartographique : CLIENT_CREDENTIALS_REQUIRED' })
    expect(err?.response?.status).toBe(401)
    expect(store.get('token')).toBe('jeton-valide')
    expect(location.href).toBe('/freelancer')
    expect((globalThis as any).window.__tntRefreshAccessToken).not.toHaveBeenCalled()
  })

  it('continue de fermer la session pour un vrai 401 hors carte', async () => {
    const err = await call('/api/v1/gofp/announcements', { status: 401, message: 'Unauthorized' })
    expect(err?.response?.status).toBe(401)
    expect(store.has('token')).toBe(false)
    expect(location.href).toBe('/login')
  })

  it('traite comme un vrai 401 une carte dont le message n’est pas celui du service cartographique', async () => {
    await call('/api/v1/gofp/maps/route', { status: 401, message: 'Jeton expiré' })
    expect(store.has('token')).toBe(false)
  })
})
