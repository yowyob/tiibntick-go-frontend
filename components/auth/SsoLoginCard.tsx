'use client'

import { ShieldCheck, TriangleAlert } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

import { AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/layout'
import { useT } from '@/context/I18nContext'
import { ssoErrorKey, ssoStartUrl } from '@/lib/ssoClient'

/**
 * Écran de connexion quand la connexion unifiée Yowyob est configurée : plus de formulaire de mot de passe, d'écran MFA ni de
 * choix d'espace ici — Yowyob One ID s'en charge. Les boutons sont de simples liens `<a>` (route serveur qui redirige).
 */
export function SsoLoginCard() {
  const tr = useT()
  const params = useSearchParams()
  const erreur = params.get('erreur')
  const next = params.get('next') || undefined

  return (
    <AuthLayout>
      <div className="space-y-6">
          <div className="space-y-2 text-center">
            <h1 className="font-serif text-[38px] leading-[1.05] text-ink">{tr('connexion.bienvenue')}</h1>
            <p className="text-[14px] leading-relaxed text-mute">{tr('auth.sso.explication')}</p>
          </div>
          <Panel>
            <div className="space-y-3">
              {erreur && (
                <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-bad/25 bg-bad/[0.05] px-3 py-2.5 text-[13.5px] text-ink">
                  <TriangleAlert size={16} className="mt-0.5 shrink-0 text-bad" aria-hidden />
                  {tr(ssoErrorKey(erreur))}
                </div>
              )}
              <Button asChild size="lg" className="w-full">
                <a href={ssoStartUrl({ next })}><ShieldCheck />{tr('auth.sso.continuer')}</a>
              </Button>
              <Button asChild variant="outline" size="lg" className="w-full">
                <Link href="/register">{tr('auth.sso.creer')}</Link>
              </Button>
            </div>
          </Panel>
      </div>
    </AuthLayout>
  )
}
