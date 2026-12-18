'use client'

import { useT } from '@/context/I18nContext'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth, readActiveProfile } from '@/context/AuthContext'
import { homePathFor, withActiveProfile } from '@/lib/auth-mapper'
import { ssoErrorKey, ssoStartUrl } from '@/lib/ssoClient'
import type { SessionResult } from '@/services/authService'

/**
 * Retour de Yowyob One ID : l'adresse YOWAUTH_REDIRECT_URI, déclarée au Kernel. Le navigateur y arrive avec `?code&state` ;
 * seule la route serveur `/api/auth/sso/callback` voit la clé de l'application et le vérificateur PKCE.
 */
export default function SsoCallbackPage() {
  const tr = useT()
  const router = useRouter()
  const { login } = useAuth()
  const [errorCode, setErrorCode] = useState<string | null>(null)
  // Le code ne sert qu'UNE fois : un seul échange, même si l'effet est rejoué (mode strict, rechargement).
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true

    const params = new URLSearchParams(window.location.search)
    // Le code ne reste ni dans l'historique ni dans un signet.
    window.history.replaceState(null, '', '/auth/callback')

    // Le portail peut revenir avec une erreur (RFC 6749 §4.1.2.1) au lieu d'un code.
    if (params.get('error')) {
      setErrorCode('access_denied')
      return
    }
    const code = params.get('code')
    const state = params.get('state')
    if (!code || !state) {
      setErrorCode('invalid_state')
      return
    }

    fetch('/api/auth/sso/callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ code, state }),
      cache: 'no-store',
    })
      .then(async (r) => {
        const data = (await r.json().catch(() => null)) as (SessionResult & { next?: string | null; error?: string }) | null
        if (!r.ok || !data?.session) throw new Error(data?.error || 'echec')
        if (data.profileWarning) console.warn('[sso] profil:', data.profileWarning)
        // Compte à deux profils : on rouvre le dernier utilisé. Sans profil : la porte « finaliser votre profil » (withAuth) s'en charge.
        const last = readActiveProfile()
        const session = last ? withActiveProfile(data.session, last) : data.session
        login(session)
        router.replace(data.next || homePathFor(session.userType))
      })
      .catch((e: Error) => setErrorCode(e.message || 'echec'))
  }, [login, router])

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="max-w-md w-full text-center space-y-4 rounded-2xl border-2 border-border bg-card p-8">
        {errorCode ? (
          <>
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">{tr(ssoErrorKey(errorCode))}</p>
            <Button asChild className="w-full bg-primary text-white">
              <a href={ssoStartUrl()}>{tr('auth.sso.recommencer')}</a>
            </Button>
            <Link href="/" className="block text-sm text-muted-foreground hover:underline">{tr('auth.sso.retour_accueil')}</Link>
          </>
        ) : (
          <p role="status" className="flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" />{tr('auth.sso.finalisation')}
          </p>
        )}
      </div>
    </div>
  )
}
