import axios from 'axios'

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

axiosInstance.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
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

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config as typeof error.config & { _retry?: boolean }
    if (typeof window === 'undefined' || error.response?.status !== 401 || !original) {
      return Promise.reject(error)
    }

    const url = String(original.url || '')
    if (url.includes('/api/auth/refresh') || original._retry) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      localStorage.removeItem('refreshToken')
      if (window.location.pathname !== '/connexion' && window.location.pathname !== '/') {
        window.location.href = '/connexion'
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
        if (window.location.pathname !== '/connexion' && window.location.pathname !== '/') {
          window.location.href = '/connexion'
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
