import { parseGatewayBody, type GatewayResult } from '@/lib/server/tnt-gateway'
import { logCoreFailure } from '@/lib/server/upstreamDiagnostics'
import { kernelHeaders } from './config'
import type { YowAuthSsoConfig } from './yowauth-sso'

/**
 * Appels du serveur au Kernel pour une session ouverte par le SSO (profil, rafraîchissement, révocation).
 *
 * Un jeton obtenu par SSO appartient à l'application cliente (KERNEL_CLIENT_ID) de ce front : elle seule peut le faire
 * tourner ou le révoquer. Ces appels ne passent donc PAS par la passerelle du Core (client « plateforme »), que le
 * Kernel refuse pour ces jetons.
 */
async function call(
  config: YowAuthSsoConfig,
  method: 'GET' | 'POST',
  path: string,
  headers: Record<string, string>,
  body?: unknown,
): Promise<GatewayResult> {
  try {
    const res = await fetch(`${config.kernelUrl}${path}`, {
      method,
      headers: kernelHeaders(config, body === undefined ? headers : { 'Content-Type': 'application/json', ...headers }),
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    })
    const text = await res.text()
    logCoreFailure('kernel-sso', method, path, res.status, text, null)
    return parseGatewayBody(text, res.status, res.statusText)
  } catch (err) {
    return {
      ok: false,
      status: 502,
      success: false,
      data: null,
      message: err instanceof Error ? err.message : 'Kernel injoignable',
      errorCode: 'KERNEL_UNREACHABLE',
      raw: null,
    } as GatewayResult
  }
}

export const kernelProfile = (config: YowAuthSsoConfig, accessToken: string, tenantId: string) =>
  call(config, 'GET', '/api/users/me', { Authorization: `Bearer ${accessToken}`, 'X-Tenant-Id': tenantId })

export const kernelRefresh = (config: YowAuthSsoConfig, refreshToken: string) =>
  call(config, 'POST', '/api/auth/refresh', {}, { refreshToken })

export const kernelLogout = (config: YowAuthSsoConfig, accessToken: string, refreshToken?: string | null) =>
  call(config, 'POST', '/api/auth/logout', { Authorization: `Bearer ${accessToken}` }, refreshToken ? { refreshToken } : {})
