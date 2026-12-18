'use client'

import { useT } from '@/context/I18nContext'
import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { SIGNUP_CHANNEL, SIGNUP_STATE_KEY } from '@/lib/yowauth'

/**
 * Retour du portail Yowyob (mode « application enregistrée »).
 *
 * Le `code` renvoyé par le portail n'est volontairement PAS utilisé : le contrat d'échange
 * n'est pas documenté et la connexion passe par /login (passerelle Core). On vérifie
 * seulement `state` (anti-CSRF), on prévient la fenêtre principale, puis on referme la pop-up.
 */
function CallbackContent() {
  const tr = useT()
  const params = useSearchParams()
  const [status, setStatus] = useState<'checking' | 'ok' | 'invalid'>('checking')

  useEffect(() => {
    const expected = window.localStorage.getItem(SIGNUP_STATE_KEY)
    const received = params.get('state')
    if (!expected || !received || expected !== received) {
      setStatus('invalid')
      return
    }
    window.localStorage.removeItem(SIGNUP_STATE_KEY)
    setStatus('ok')
    try {
      const channel = new BroadcastChannel(SIGNUP_CHANNEL)
      channel.postMessage({ type: 'signup-done' })
      channel.close()
    } catch {
      /* BroadcastChannel indisponible : l'utilisateur utilisera le bouton. */
    }
    const t = window.setTimeout(() => window.close(), 1500)
    return () => window.clearTimeout(t)
  }, [params])

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="max-w-md w-full text-center space-y-4 rounded-2xl border-2 border-border bg-card p-8">
        {status === 'checking' && <p className="text-muted-foreground">{tr('auth.yowauth.callback.verification')}</p>}
        {status === 'ok' && (
          <>
            <h1 className="text-xl font-bold text-foreground">{tr('auth.yowauth.callback.compte_yowyob_pret')}</h1>
            <p className="text-sm text-muted-foreground">
              {tr('auth.yowauth.callback.vous_pouvez_fermer_cette_fenetre')}
            </p>
          </>
        )}
        {status === 'invalid' && (
          <>
            <h1 className="text-xl font-bold text-foreground">{tr('auth.yowauth.callback.retour_non_reconnu')}</h1>
            <p className="text-sm text-muted-foreground">
              {tr('auth.yowauth.callback.cette_page_n_a_pas')}
            </p>
          </>
        )}
        <Button asChild className="w-full bg-primary text-white">
          <Link href="/login?created=1">{tr('auth.yowauth.callback.se_connecter')}</Link>
        </Button>
      </div>
    </div>
  )
}

export default function YowauthCallbackPage() {
  return (
    <Suspense fallback={null}>
      <CallbackContent />
    </Suspense>
  )
}
