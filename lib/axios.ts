import axios from 'axios'
import { begin, end } from '@/lib/client/activity'
import { emitRefusal, readRefusal } from '@/lib/account'
import { followWindows, hasMore } from '@/lib/client/pagination'
import { normalizeCoreDates } from '@/lib/coreDates'

/**
 * Browser → same-origin Core gateway (avoids Core CORS 403 on preflight).
 * Server components / rare SSR: fall back to TNT_CORE_URL directly.
 */
function resolveBaseURL(): string {
  if (typeof window !== 'undefined') {
    return '/api/core-gateway'
  }
  const core = (process.env.TNT_CORE_URL || process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '')
  return core || '/api/core-gateway'
}

const axiosInstance = axios.create({
  baseURL: resolveBaseURL(),
  timeout: 120000,
})

type Tracked = { _trackId?: number }

axiosInstance.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      // Alimente l'animation d'attente longue (plus de 5 s) pour TOUTE requête, lecture ou écriture.
      ;(config as typeof config & Tracked)._trackId = begin(String(config.method || 'get').toLowerCase() !== 'get')
      const token = localStorage.getItem('token')
      if (token) {
        config.headers.set('Authorization', `Bearer ${token.trim()}`)
      }
      const userRaw = localStorage.getItem('user')
      if (userRaw) {
        try {
          const user = JSON.parse(userRaw)
          if (user?.tenantId) {
            config.headers.set('X-Tenant-Id', user.tenantId)
          }
        } catch {
          /* ignore */
        }
      }
      // Let the browser set multipart boundary — never force multipart Content-Type.
      if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
        if (typeof config.headers?.delete === 'function') {
          config.headers.delete('Content-Type')
        } else if (config.headers) {
          delete (config.headers as Record<string, unknown>)['Content-Type']
        }
      }
    }
    return config
  },
  (error) => Promise.reject(error)
)

let isRefreshing = false
let waitQueue: Array<(token: string | null) => void> = []

function flushQueue(token: string | null) {
  waitQueue.forEach((cb) => cb(token))
  waitQueue = []
}

// Premier maillon des réponses : la requête n'est plus « en cours », qu'elle réussisse ou échoue.
axiosInstance.interceptors.response.use(
  async (response) => {
    end((response.config as Tracked | undefined)?._trackId)
    // Liste fenêtrée par le Core (X-Has-More: true) : on lit les fenêtres suivantes, l'écran reçoit la liste entière.
    const cfg = response.config as typeof response.config & { _window?: boolean }
    const method = String(cfg?.method || 'get').toLowerCase()
    if (method === 'get' && !cfg?._window && Array.isArray(response.data) && hasMore(response.headers) && !(cfg?.params && 'offset' in cfg.params)) {
      const rows = await followWindows<unknown>(
        { rows: response.data, headers: response.headers as Record<string, unknown> },
        async (offset) => {
          const page = await axiosInstance.get(String(cfg.url), {
            baseURL: cfg.baseURL,
            params: { ...(cfg.params || {}), offset },
            _window: true,
          } as typeof cfg)
          return { rows: Array.isArray(page.data) ? page.data : [], headers: page.headers as Record<string, unknown> }
        },
      )
      response.data = rows
    }
    // Les instants du Core arrivent en secondes (nombre) : on les rend en texte ISO avant que les écrans les lisent.
    if (response.data && typeof response.data === 'object') normalizeCoreDates(response.data)
    return response
  },
  (error) => {
    end((error?.config as Tracked | undefined)?._trackId)
    // Un compte restreint, suspendu ou banni, ou une identité à vérifier : l'écran l'explique (l'erreur continue son chemin).
    const refusal = readRefusal(error)
    if (refusal) emitRefusal(refusal)
    return Promise.reject(error)
  },
)

/**
 * Un 401 venu du service cartographique (« Service cartographique : CLIENT_CREDENTIALS_REQUIRED », jeton refusé par Yowyob
 * Location & Maps) ne dit rien de la session TiiBnTick : la personne reste connectée, seule la carte est indisponible.
 */
export function isMapsRefusal(error: any): boolean {
  const url = String(error?.config?.url || '')
  if (!url.includes('/gofp/maps/')) return false
  const body = error?.response?.data
  const text = typeof body === 'string' ? body : JSON.stringify(body ?? '')
  return /Service cartographique/i.test(text)
}

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config as typeof error.config & { _retry?: boolean }
    if (typeof window === 'undefined' || error.response?.status !== 401 || !original || isMapsRefusal(error)) {
      return Promise.reject(error)
    }

    const url = String(original.url || '')
    if (url.includes('/api/auth/refresh') || original._retry) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      localStorage.removeItem('refreshToken')
      if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
        window.location.href = '/login'
      }
      return Promise.reject(error)
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        waitQueue.push((token) => {
          if (!token) {
            reject(error)
            return
          }
          original.headers = original.headers || {}
          original.headers.Authorization = `Bearer ${token}`
          resolve(axiosInstance(original))
        })
      })
    }

    original._retry = true
    isRefreshing = true

    try {
      const refreshFn = (window as any).__tntRefreshAccessToken as
        | (() => Promise<string | null>)
        | undefined
      const newToken = refreshFn ? await refreshFn() : null
      flushQueue(newToken)
      if (!newToken) {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        localStorage.removeItem('refreshToken')
        if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
          window.location.href = '/login'
        }
        return Promise.reject(error)
      }
      original.headers = original.headers || {}
      original.headers.Authorization = `Bearer ${newToken}`
      return axiosInstance(original)
    } catch (e) {
      flushQueue(null)
      return Promise.reject(e)
    } finally {
      isRefreshing = false
    }
  }
)

export default axiosInstance
