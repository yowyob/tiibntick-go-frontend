import { logCoreFailure } from '@/lib/server/upstreamDiagnostics'
/**
 * Server-only client for TiiBnTick Core platform gateway (AUTH scope)
 * and JWT-authenticated Core APIs (actors, etc.).
 */

const CORE_URL = (process.env.TNT_CORE_URL || process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '')
const CLIENT_ID = process.env.TNT_PLATFORM_CLIENT_ID || ''
const API_KEY = process.env.TNT_PLATFORM_API_KEY || ''

export class GatewayConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GatewayConfigError'
  }
}

export function getCoreUrl() {
  return CORE_URL
}

/** Optional default service zones for new freelancers (comma-separated UUIDs). */
export function getDefaultServiceZoneIds(): string[] {
  const raw = process.env.TNT_DEFAULT_SERVICE_ZONE_IDS || ''
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function assertGatewayConfig() {
  if (!CORE_URL || !CLIENT_ID || !API_KEY) {
    throw new GatewayConfigError(
      'Configuration gateway manquante (TNT_CORE_URL, TNT_PLATFORM_CLIENT_ID, TNT_PLATFORM_API_KEY).'
    )
  }
}

export type GatewayResult<T = unknown> = {
  ok: boolean
  status: number
  success?: boolean
  data?: T
  message?: string
  errorCode?: string
  raw: unknown
}

export function parseGatewayBody(text: string, status: number, statusText: string): GatewayResult {
  let raw: any = null
  try {
    raw = text ? JSON.parse(text) : null
  } catch {
    raw = { message: text || statusText }
  }

  const success = raw?.success !== false && status >= 200 && status < 300
  const data = raw?.data !== undefined ? raw.data : raw
  // Le Core renvoie `error` sous forme d'objet {code, message, …} (ApiResponse) ou de chaîne (autres routes).
  const errObj = raw?.error && typeof raw.error === 'object' ? raw.error : null
  const message =
    (typeof raw?.message === 'string' ? raw.message : undefined) ||
    (typeof errObj?.message === 'string' ? errObj.message : undefined) ||
    (typeof raw?.error === 'string' ? raw.error : undefined) ||
    (typeof raw?.errorCode === 'string' ? raw.errorCode : undefined) ||
    (typeof errObj?.code === 'string' ? errObj.code : undefined) ||
    (!(status >= 200 && status < 300) ? `Core error (${status})` : undefined)

  return {
    ok: status >= 200 && status < 300 && success !== false,
    status,
    success,
    data,
    message,
    errorCode: raw?.errorCode ?? (typeof errObj?.code === 'string' ? errObj.code : undefined),
    raw,
  }
}

/** Call Core platform auth proxy: POST /api/v1/auth/... */
export async function gatewayAuthPost<T = unknown>(
  path: string,
  body: unknown,
  authorization?: string | null
): Promise<GatewayResult<T>> {
  assertGatewayConfig()

  const url = `${CORE_URL}/api/v1/auth${path.startsWith('/') ? path : `/${path}`}`
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Client-Id': CLIENT_ID,
    'X-Api-Key': API_KEY,
    Accept: 'application/json',
  }
  if (authorization) {
    headers.Authorization = authorization.startsWith('Bearer ')
      ? authorization
      : `Bearer ${authorization}`
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: body === undefined || body === null ? undefined : JSON.stringify(body),
    cache: 'no-store',
  })

  const text = await res.text()
  logCoreFailure('core-auth', 'POST', `/api/v1/auth${path.startsWith('/') ? path : `/${path}`}`, res.status, text, null)
  return parseGatewayBody(text, res.status, res.statusText) as GatewayResult<T>
}

/**
 * Call Core business API with user Bearer JWT
 * (e.g. POST /api/v1/clients, POST /api/v1/freelancers).
 */
export async function coreBearerPost<T = unknown>(
  path: string,
  body: unknown,
  accessToken: string,
  extraHeaders?: Record<string, string>
): Promise<GatewayResult<T>> {
  return coreBearerRequest<T>('POST', path, body, accessToken, extraHeaders)
}

/** Generic JWT call to Core (GET/POST/PUT/PATCH/DELETE). */
export async function coreBearerRequest<T = unknown>(
  method: string,
  path: string,
  body: unknown,
  accessToken: string,
  extraHeaders?: Record<string, string>
): Promise<GatewayResult<T>> {
  if (!CORE_URL) {
    throw new GatewayConfigError('TNT_CORE_URL / NEXT_PUBLIC_API_URL is missing.')
  }
  if (!accessToken) {
    throw new GatewayConfigError('accessToken missing for the Core business call.')
  }

  const url = `${CORE_URL}${path.startsWith('/') ? path : `/${path}`}`
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: accessToken.startsWith('Bearer ') ? accessToken : `Bearer ${accessToken}`,
    ...extraHeaders,
  }
  const upper = method.toUpperCase()
  const hasBody = upper !== 'GET' && upper !== 'HEAD' && body !== undefined
  if (hasBody && !headers['Content-Type'] && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }

  const res = await fetch(url, {
    method: upper,
    headers,
    body: hasBody
      ? body instanceof FormData || typeof body === 'string'
        ? (body as BodyInit)
        : JSON.stringify(body)
      : undefined,
    cache: 'no-store',
  })

  const text = await res.text()
  logCoreFailure('core-bearer', upper, path, res.status, text, headers.Authorization)
  return parseGatewayBody(text, res.status, res.statusText) as GatewayResult<T>
}
