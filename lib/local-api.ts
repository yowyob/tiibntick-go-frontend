import axios from 'axios'

/**
 * Client for Next.js App Router routes that stay local (Prisma / BFF),
 * e.g. /api/missions, chat négociation, /api/delivery-persons/.../policies.
 * Auth headers mirrored from the Core browser client.
 */
const localApi = axios.create({
  baseURL: '',
  timeout: 120000,
})

localApi.interceptors.request.use((config) => {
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
  }
  return config
})

export default localApi
