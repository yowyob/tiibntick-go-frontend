'use client'

import { useT } from '@/context/I18nContext'
import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { ExternalLink, Truck, User, Check, ArrowRight } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/button'
import {
  SIGNUP_CHANNEL,
  YOWAUTH_URL,
  buildSignupUrl,
  readPendingRole,
  writePendingRole,
  type TntRole,
} from '@/lib/yowauth'
import { ssoStartUrl, useSsoEnabled } from '@/lib/ssoClient'

/**
 * Création de compte : entièrement déléguée au portail Yowyob (yowauth).
 * Le portail gère formulaire, captcha, règles de mot de passe et vérification d'email.
 * Ensuite le compte se connecte ici (/login) et son profil TiiBnTick est créé
 * automatiquement avec le rôle choisi ci-dessous.
 */
function parseRole(raw: string | null): TntRole | null {
  if (raw === 'client') return 'client'
  if (raw === 'freelancer' || raw === 'livreur') return 'freelancer'
  return null
}

function RegisterContent() {
  const tr = useT()
  const t = useT()
  const router = useRouter()
  const searchParams = useSearchParams()

  const sso = useSsoEnabled()
  const [role, setRole] = useState<TntRole | null>(null)
  const [opened, setOpened] = useState(false)
  const [popupBlocked, setPopupBlocked] = useState(false)

  // Rôle : paramètre d'URL en priorité, sinon choix précédent.
  useEffect(() => {
    setRole(parseRole(searchParams.get('role')) ?? readPendingRole())
  }, [searchParams])

  // Mode « application enregistrée » : le callback prévient cette fenêtre quand le portail a terminé.
  useEffect(() => {
    let channel: BroadcastChannel | null = null
    try {
      channel = new BroadcastChannel(SIGNUP_CHANNEL)
      channel.onmessage = (e) => {
        if (e.data?.type === 'signup-done') router.push('/login?created=1')
      }
    } catch {
      /* ignoré */
    }
    return () => channel?.close()
  }, [router])

  const chooseRole = (r: TntRole) => {
    setRole(r)
    writePendingRole(r)
  }

  const openPortal = () => {
    if (!role) return
    writePendingRole(role)
    const { url } = buildSignupUrl()
    const popup = window.open(url, 'yowauth-signup', 'popup=yes,width=520,height=780')
    if (!popup) {
      // Pop-up bloquée : on bascule sur un nouvel onglet classique.
      setPopupBlocked(true)
      window.open(url, '_blank', 'noopener')
    }
    setOpened(true)
  }

  return (
    <AuthLayout>
            <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-full max-w-lg space-y-6"
      >
        <div className="text-center space-y-1">
          <h1 className="font-serif text-[36px] leading-[1.05] text-ink">{t('inscription.creer_votre_compte')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('inscription.la_creation_de_compte_se')}
          </p>
        </div>

        <Card className="border border-line shadow-none rounded-xl bg-panel">
          <CardContent className="p-6 md:p-8 space-y-6">
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">{t('inscription.1_comment_voulez_vous_utiliser')}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    { id: 'freelancer', label: tr('inscription.livreur_freelance'), hint: tr('inscription.je_livre_des_colis'), Icon: Truck },
                    { id: 'client', label: 'Client', hint: tr('inscription.j_expedie_des_colis'), Icon: User },
                  ] as const
                ).map(({ id, label, hint, Icon }) => {
                  const active = role === id
                  return (
                    <motion.button
                      key={id}
                      type="button"
                      onClick={() => chooseRole(id)}
                      aria-pressed={active}
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 26 }}
                      className={`text-left rounded-xl border p-4 transition-colors flex items-start gap-3 ${
                        active ? 'border-accent bg-accent-soft/60' : 'border-line hover:border-accent/50 bg-panel'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                          active ? 'bg-accent text-accent-ink' : 'bg-sunken text-mute'
                        }`}
                      >
                        {active ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                      </div>
                      <div>
                        <p className="font-semibold text-foreground">{label}</p>
                        <p className="text-xs text-muted-foreground">{hint}</p>
                      </div>
                    </motion.button>
                  )
                })}
              </div>
            </section>

            {sso ? (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-foreground">{tr('auth.sso.etape_creer')}</h2>
                <p className="text-sm text-muted-foreground">{tr('auth.sso.explication_creation')}</p>
                {role ? (
                  <Button asChild className="w-full h-12 rounded-xl font-semibold">
                    <a href={ssoStartUrl({ prompt: 'create', role })}>
                      <ExternalLink className="w-4 h-4 mr-2" />
                      {tr('auth.sso.creer')}
                    </a>
                  </Button>
                ) : (
                  <>
                    <Button type="button" disabled className="w-full h-12 rounded-xl font-semibold">
                      <ExternalLink className="w-4 h-4 mr-2" />
                      {tr('auth.sso.creer')}
                    </Button>
                    <p className="text-xs text-muted-foreground">{t('inscription.choisissez_d_abord_votre_profil')}</p>
                  </>
                )}
              </section>
            ) : sso === false ? (
              <>
            <section className="space-y-3">
                <h2 className="text-sm font-semibold text-foreground">{t('inscription.2_creez_votre_compte_yowyob')}</h2>
                <p className="text-sm text-muted-foreground">
                  {t('inscription.une_fenetre_s_ouvre_sur')} <span className="font-mono">{YOWAUTH_URL.replace(/^https?:\/\//, '')}</span>{t('inscription.renseignez_le_formulaire_resolvez_le')}{' '}
                  <strong>{t('inscription.confirmez_votre_adresse_email')}</strong> {t('inscription.avec_le_lien_recu_sans')}
                </p>
                <Button
                  type="button"
                  disabled={!role}
                  onClick={openPortal}
                  className="w-full h-12 rounded-xl font-semibold"
                >
                  <ExternalLink className="w-4 h-4 mr-2" />
                  {t('inscription.creer_mon_compte_sur_yowyob')}
                </Button>
                {!role && <p className="text-xs text-muted-foreground">{t('inscription.choisissez_d_abord_votre_profil')}</p>}
                {popupBlocked && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    {t('inscription.votre_navigateur_a_bloque_la')}
                  </p>
                )}
              </section>
  
              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-foreground">{t('inscription.3_connectez_vous_ici')}</h2>
                <p className="text-sm text-muted-foreground">
                  {t('inscription.une_fois_l_email_confirme')}{' '}
                  {role === 'client' ? 'client' : role === 'freelancer' ? 'livreur' : 'TiiBnTick'} {t('inscription.est_cree_automatiquement')}
                </p>
                <Button
                  asChild
                  variant={opened ? 'default' : 'outline'}
                  className={`w-full h-12 rounded-xl font-semibold ${opened ? 'bg-primary text-white hover:bg-orange-700' : ''}`}
                >
                  <Link href="/login?created=1">
                    {t('inscription.j_ai_cree_mon_compte')} <ArrowRight className="w-4 h-4 ml-2" />
                  </Link>
                </Button>
              </section>
                </>
            ) : null}
          </CardContent>
        </Card>

        <p className="text-center text-sm text-muted-foreground">
          {t('inscription.deja_un_compte')}{' '}
          <Link href="/login" className="text-primary font-bold hover:underline">
            {t('auth.yowauth.callback.se_connecter')}
          </Link>
        </p>
      </motion.div>
    </AuthLayout>
  )
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterContent />
    </Suspense>
  )
}
