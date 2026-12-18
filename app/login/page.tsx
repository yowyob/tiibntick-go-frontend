'use client'
import { useI18n, useT } from '@/context/I18nContext'
import { pickContext, recallProfileContext, rememberProfileContext } from '@/lib/lastContext'
import LanguageSwitcher from '@/components/LanguageSwitcher'

import React, { Suspense, useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/button'
import { Mail, Lock, Eye, EyeOff, Building2, ArrowLeft, Check, Truck, User } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth, readActiveProfile } from '@/context/AuthContext'
import { homePathFor, isStaffUserType, withActiveProfile } from '@/lib/auth-mapper'
import {
  login as loginApi,
  selectContext as selectContextApi,
  confirmMfa as confirmMfaApi,
  ensureBusinessProfile,
  isMfaChallenge,
  type LoginContextOption,
  type MfaChallenge,
  type SessionResult,
} from '@/services/authService'
import { MfaCodeForm } from '@/components/auth/MfaCodeForm'
import { motion, AnimatePresence } from 'framer-motion'
import { readPendingRole, writePendingRole } from '@/lib/yowauth'
import { useSsoEnabled } from '@/lib/ssoClient'
import { SsoLoginCard } from '@/components/auth/SsoLoginCard'

function redirectForUser(userType: string): string {
  return homePathFor(userType)
}

export default function LoginPage() {
  const tr = useT()
  const t = useT()
  const { language: chosenLanguage } = useI18n()
  const router = useRouter()
  const { login } = useAuth()
  // Connexion unifiée Yowyob configurée : plus de formulaire ici (null = on ne sait pas encore, false = ancien formulaire).
  const sso = useSsoEnabled()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [selectionToken, setSelectionToken] = useState<string | null>(null)
  const [contexts, setContexts] = useState<LoginContextOption[]>([])
  const [selectedContextId, setSelectedContextId] = useState<string | null>(null)

  // Écran MFA : défini uniquement si le Kernel a répondu CONFIRM_MFA.
  const [mfa, setMfa] = useState<MfaChallenge | null>(null)
  // Compte connecté mais sans profil TiiBnTick : on propose d'en créer un.
  const [pendingSession, setPendingSession] = useState<SessionResult['session'] | null>(null)

  // Arrivée depuis la création de compte Yowyob (/register ou retour du portail).
  const [justCreated, setJustCreated] = useState(false)
  useEffect(() => {
    setJustCreated(new URLSearchParams(window.location.search).get('created') === '1')
  }, [])

  const view: 'credentials' | 'contexts' | 'mfa' | 'profile' = pendingSession
    ? 'profile'
    : mfa
      ? 'mfa'
      : selectionToken
        ? 'contexts'
        : 'credentials'

  /**
   * `restore` : rouvre le dernier profil utilisé quand le compte a client ET livreur.
   * Désactivé juste après la création d'un profil (le profil créé doit rester actif).
   */
  const applySession = (session: Parameters<typeof login>[0], restore = true) => {
    writePendingRole(null)
    const last = restore ? readActiveProfile() : null
    const finalSession = last ? { ...withActiveProfile(session, last) } : session
    // The space where the profile was found: offered first next time, so the person is not sent to an empty one.
    const used = contexts.find((c) => c.contextId === selectedContextId)
    if (used && contexts.length > 1) rememberProfileContext(email, { contextId: used.contextId, kind: used.kind, tenantId: used.tenantId })
    login(finalSession)
    router.push(redirectForUser(finalSession.userType))
  }

  /** Point d'entrée commun une fois le Kernel satisfait (login direct, contexte ou MFA). */
  const handleOutcome = (result: SessionResult | MfaChallenge) => {
    if (isMfaChallenge(result)) {
      setMfa(result)
      return
    }
    if (result.profileWarning) console.warn('[connexion] profil:', result.profileWarning)
    if (result.profileMissing && !isStaffUserType(result.session.userType)) {
      // The profile exists in another space of this account: send the person back to it, never to a creation form.
      const remembered = recallProfileContext(email)
      if (contexts.length > 1 && remembered && remembered.contextId !== selectedContextId && contexts.some((c) => c.contextId === remembered.contextId)) {
        setSelectedContextId(remembered.contextId)
        setError(tr('connexion.profile_in_other_space'))
        return
      }
      // Rôle choisi à l'inscription : on crée le profil sans redemander.
      const wanted = readPendingRole()
      if (wanted) {
        void handleCreateProfile(wanted, result.session)
        return
      }
      setPendingSession(result.session)
      return
    }
    applySession(result.session)
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)

    try {
      const result = await loginApi(email, password)
      if (!isMfaChallenge(result) && result.needsContextSelection) {
        setSelectionToken(result.selectionToken)
        setContexts(result.contexts)
        // « Espace partagé » en premier choix si le compte en a un.
        setSelectedContextId(pickContext(result.contexts, recallProfileContext(email))?.contextId ?? null)
        return
      }
      handleOutcome(result as SessionResult | MfaChallenge)
    } catch (err: any) {
      setError(err?.message || tr('connexion.email_ou_mot_de_passe'))
    } finally {
      setIsLoading(false)
    }
  }

  const handleSelectContext = async () => {
    if (!selectionToken || !selectedContextId) return
    setIsLoading(true)
    setError(null)
    try {
      handleOutcome(
        await selectContextApi({ selectionToken, contextId: selectedContextId }),
      )
    } catch (err: any) {
      setError(err?.message || tr('connexion.impossible_de_selectionner_ce_contexte'))
    } finally {
      setIsLoading(false)
    }
  }

  const handleMfaSubmit = async (code: string) => {
    if (!mfa) return
    setIsLoading(true)
    setError(null)
    try {
      handleOutcome(await confirmMfaApi({ mfaToken: mfa.mfaToken, code }))
    } catch (err: any) {
      setError(err?.message || tr('connexion.code_invalide_ou_expire'))
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateProfile = async (
    role: 'client' | 'freelancer',
    sessionArg: SessionResult['session'] | null = pendingSession,
  ) => {
    const pending = sessionArg
    if (!pending) return
    setIsLoading(true)
    setError(null)
    try {
      const profile = await ensureBusinessProfile({
        role,
        accessToken: pending.token,
        tenantId: pending.tenantId,
        // The language is asked from the start and saved for good with the profile.
        preferredLanguage: chosenLanguage,
      })
      applySession({
        ...pending,
        userType: role === 'freelancer' ? 'LIVREUR' : 'CLIENT',
        clientId: profile.clientId ?? pending.clientId,
        deliveryPersonId: profile.deliveryPersonId ?? pending.deliveryPersonId,
        actorId: profile.actorId ?? pending.actorId,
      }, false)
    } catch (err: any) {
      setError(err?.message || tr('connexion.creation_du_profil_impossible'))
      // Bascule sur l'écran de choix manuel pour permettre de réessayer.
      setPendingSession(pending)
    } finally {
      setIsLoading(false)
    }
  }

  const backToCredentials = () => {
    setSelectionToken(null)
    setContexts([])
    setSelectedContextId(null)
    setMfa(null)
    setPendingSession(null)
    setPassword('')
    setError(null)
  }

  if (sso === null) return <div className="min-h-screen bg-background" aria-busy="true" />
  if (sso) return <Suspense fallback={null}><SsoLoginCard /></Suspense>

  return (
    <AuthLayout>
            <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-full max-w-md space-y-6"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="text-center">
            <h1 className="font-serif text-[36px] leading-[1.05] text-ink mb-1">
              {view === 'contexts'
                ? tr('connexion.choisir_un_contexte')
                : view === 'mfa'
                  ? tr('connexion.verification_en_deux_etapes')
                  : view === 'profile'
                    ? tr('auth.missingprofilegate.finaliser_votre_profil')
                    : tr('connexion.bienvenue')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {view === 'contexts'
                ? tr('connexion.plusieurs_espaces_sont_lies_a')
                : view === 'mfa'
                  ? tr('connexion.confirmez_votre_identite_pour_continuer')
                  : view === 'profile'
                    ? tr('connexion.ce_compte_n_a_pas')
                    : tr('connexion.connectez_vous_a_votre_compte')}
            </p>
          </div>
        </div>

        <Card className="border border-line shadow-none rounded-xl overflow-hidden bg-panel">
          <CardContent className="p-6 md:p-8">
            <AnimatePresence mode="wait">
              {view === 'credentials' ? (
                <motion.form
                  key="credentials"
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  onSubmit={handleLogin}
                  className="space-y-5"
                >
                  {justCreated && !error && (
                    <div className="p-3 bg-ok/[0.06] border border-ok/25 text-ok text-sm rounded-lg">
                      {t('connexion.compte_cree_sur_yowyob_confirmez')}
                    </div>
                  )}
                  {error && (
                    <div className="p-3 bg-bad/[0.06] border border-bad/25 text-bad text-sm rounded-lg">
                      {error}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label className="text-foreground/90 text-sm font-medium">{t('connexion.adresse_email')}</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-primary" />
                      <Input
                        type="email"
                        placeholder="votre@email.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className="pl-10 h-12 rounded-xl border-border focus:border-primary focus:ring-primary transition-all text-base"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-foreground/90 text-sm font-medium">{t('connexion.mot_de_passe')}</Label>
                      <Link
                        href="/forgot-password"
                        className="text-sm text-primary hover:text-accent-strong font-medium hover:underline"
                      >
                        {t('connexion.oublie')}
                      </Link>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-primary" />
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="pl-10 pr-10 h-12 rounded-xl border-border focus:border-primary focus:ring-primary transition-all text-base"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? tr('connexion.masquer_le_mot_de_passe') : tr('connexion.afficher_le_mot_de_passe')}
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                      >
                        {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-12 rounded-xl text-base font-semibold shadow-md transition-all active:scale-[0.98] mt-4"
                  >
                    {isLoading ? (
                      <div className="flex items-center gap-2">
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        {t('connexion.connexion_en_cours')}
                      </div>
                    ) : (
                      tr('auth.yowauth.callback.se_connecter')
                    )}
                  </Button>
                </motion.form>
              ) : view === 'mfa' && mfa ? (
                <motion.div
                  key="mfa"
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                >
                  <MfaCodeForm
                    challenge={mfa}
                    isLoading={isLoading}
                    error={error}
                    onSubmit={handleMfaSubmit}
                    onBack={backToCredentials}
                  />
                </motion.div>
              ) : view === 'profile' ? (
                <motion.div
                  key="profile"
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  className="space-y-4"
                >
                  {error && (
                    <div className="p-3 bg-bad/[0.06] border border-bad/25 text-bad text-sm rounded-lg">
                      {error}
                    </div>
                  )}
                  <p className="text-sm text-muted-foreground">
                    {t('connexion.votre_compte_est_valide_mais')}
                  </p>
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <div>
                      <p className="text-sm font-medium">{t('language.creation.label')}</p>
                      <p className="text-xs text-muted-foreground">{t('language.creation.hint')}</p>
                    </div>
                    <LanguageSwitcher />
                  </div>
                  <Button
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleCreateProfile('freelancer')}
                    className="w-full h-14 rounded-xl font-semibold justify-start gap-3"
                  >
                    <Truck className="w-5 h-5" /> {t('connexion.creer_un_profil_livreur_freelance')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isLoading}
                    onClick={() => handleCreateProfile('client')}
                    className="w-full h-14 rounded-xl border-border font-semibold justify-start gap-3"
                  >
                    <User className="w-5 h-5" /> {t('connexion.creer_un_profil_client')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isLoading}
                    onClick={backToCredentials}
                    className="w-full"
                  >
                    <ArrowLeft className="w-4 h-4 mr-2" /> {t('admin.annuler')}
                  </Button>
                </motion.div>
              ) : (
                <motion.div
                  key="contexts"
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  className="space-y-4"
                >
                  {error && (
                    <div className="p-3 bg-bad/[0.06] border border-bad/25 text-bad text-sm rounded-lg">
                      {error}
                    </div>
                  )}

                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {contexts.map((ctx) => {
                      const active = selectedContextId === ctx.contextId
                      return (
                        <button
                          key={ctx.contextId}
                          type="button"
                          onClick={() => setSelectedContextId(ctx.contextId)}
                          className={`w-full text-left rounded-xl border-2 p-4 transition-all flex items-start gap-3 ${
                            active
                              ? 'border-primary bg-primary/10'
                              : 'border-border hover:border-primary/50 bg-card'
                          }`}
                        >
                          <div
                            className={`mt-0.5 w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                              active ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            {active ? <Check className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-foreground truncate">{ctx.label}</p>
                            <p className="text-xs text-muted-foreground mt-0.5 truncate">
                              {ctx.tenantId ? `Tenant ${ctx.tenantId.slice(0, 8)}…` : ctx.contextId.slice(0, 12)}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  <div className="flex gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={backToCredentials}
                      disabled={isLoading}
                      className="flex-1 h-12 rounded-xl border-border"
                    >
                      <ArrowLeft className="w-4 h-4 mr-2" />
                      {t('connexion.retour')}
                    </Button>
                    <Button
                      type="button"
                      onClick={handleSelectContext}
                      disabled={isLoading || !selectedContextId}
                      className="flex-[1.4] h-12 rounded-xl font-semibold"
                    >
                      {isLoading ? tr('connexion.validation') : 'Continuer'}
                    </Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </CardContent>
        </Card>

        {view === 'credentials' && (
          <p className="text-center text-sm text-muted-foreground">
            {t('connexion.pas_encore_de_compte')}{' '}
            <Link href="/register" className="text-primary font-bold hover:underline">
              {t('connexion.s_inscrire')}
            </Link>
          </p>
        )}
      </motion.div>
    </AuthLayout>
  )
}
