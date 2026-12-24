import { ssoConfig } from './config'

/**
 * Les applications proposées par le lanceur. `sso` : l'application expose /api/auth/sso/start et accepte
 * l'organisation visée ; les autres gardent un lien vers leur accueil. `devTwin` : elle a une jumelle de
 * développement (stockman → stockman-dev).
 */
export type AppLink = { id: string; name: string; group: 'tiibntick' | 'yowyob'; href: string }

type App = { id: string; name: string; group: AppLink['group']; url: string; sso?: boolean; devTwin?: boolean }

export type AppContext = { organizationId?: string; agencyId?: string; admin?: boolean; ssoSession?: boolean }

function catalogue(portalUrl: string | undefined, admin: boolean): App[] {
  // Même variable que la redirection /admin de next.config.mjs.
  const console = new URL(process.env.ADMIN_CONSOLE_URL || 'https://tiibntick.yowyob.com/admin')
  return [
    { id: 'site', name: 'TiiBnTick', group: 'tiibntick', url: console.origin },
    ...(admin ? [{ id: 'admin', name: 'Administration', group: 'tiibntick' as const, url: console.origin, sso: true }] : []),
    { id: 'agency', name: 'Agency', group: 'tiibntick', url: 'https://tiiagency-dev.yowyob.com' },
    { id: 'point', name: 'Point', group: 'tiibntick', url: 'https://tiipoint-dev.yowyob.com' },
    { id: 'market', name: 'Market', group: 'tiibntick', url: 'https://tiimarket-dev.yowyob.com' },
    { id: 'link', name: 'Link', group: 'tiibntick', url: 'https://tiilink-dev.yowyob.com', sso: true },
    { id: 'stockman', name: 'Stockman', group: 'yowyob', url: 'https://stockman.yowyob.com', sso: true, devTwin: true },
    { id: 'fabric', name: 'Fabric', group: 'yowyob', url: 'https://fabric.yowyob.com', sso: true, devTwin: true },
    { id: 'ksm', name: 'KSM', group: 'yowyob', url: 'https://ksm.yowyob.com', sso: true, devTwin: true },
    ...(portalUrl ? [{ id: 'account', name: 'Yowyob One ID', group: 'yowyob' as const, url: portalUrl }] : []),
  ]
}

/**
 * Les adresses des tuiles. L'environnement suit le PORTAIL auquel ce front est branché, et non le nom de l'hôte : en
 * production, TiiBnTick parle au Kernel de développement, où les applications en production ne connaissent ni la
 * session ni les organisations.
 */
export function appLinks(context: AppContext): AppLink[] {
  const portalUrl = ssoConfig()?.portalUrl
  const dev = !!portalUrl && /(^|[.-])dev\./.test(new URL(portalUrl).hostname)
  return catalogue(portalUrl, !!context.admin).map(({ id, name, group, url, sso, devTwin }) => {
    const target = new URL(url)
    if (dev && devTwin) target.hostname = target.hostname.replace(/^([^.]+)\./, '$1-dev.')
    if (sso && context.ssoSession) {
      target.pathname = '/api/auth/sso/start'
      target.search = ''
      if (context.organizationId) target.searchParams.set('organization_id', context.organizationId)
      if (context.agencyId) target.searchParams.set('agency_id', context.agencyId)
    }
    return { id, name, group, href: target.toString() }
  })
}
