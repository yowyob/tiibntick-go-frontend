'use client'
import { useEffect, useState } from 'react'

/** Boutons « Connexion » / « Créer un compte » : de simples liens vers la route serveur qui redirige vers Yowyob One ID. */
export function ssoStartUrl(opts: { prompt?: 'login' | 'create'; role?: 'client' | 'freelancer'; next?: string } = {}): string {
  const q = new URLSearchParams()
  if (opts.prompt) q.set('prompt', opts.prompt)
  if (opts.role) q.set('role', opts.role)
  if (opts.next) q.set('next', opts.next)
  const s = q.toString()
  return `/api/auth/sso/start${s ? `?${s}` : ''}`
}

/** true = connexion unifiée configurée (le formulaire de mot de passe est alors fermé), false = ancien formulaire, null = inconnu. */
export function useSsoEnabled(): boolean | null {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    fetch('/api/auth/sso/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d) => alive && setEnabled(d?.enabled === true))
      .catch(() => alive && setEnabled(false))
    return () => {
      alive = false
    }
  }, [])
  return enabled
}

/** Message de l'erreur renvoyée par le serveur (code SSO) ou par le portail. */
export function ssoErrorKey(code: string | null | undefined): string {
  switch (code) {
    case 'login_expired':
    case 'invalid_state':
      return 'auth.sso.expiree'
    case 'invalid_grant':
      return 'auth.sso.code_utilise'
    case 'access_denied':
      return 'auth.sso.refusee'
    case 'sso-indisponible':
    case 'sso_indisponible':
      return 'auth.sso.indisponible'
    default:
      return 'auth.sso.echec'
  }
}
