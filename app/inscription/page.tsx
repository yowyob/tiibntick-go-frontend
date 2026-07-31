'use client'
import { ThemeToggle } from '@/components/theme-toggle'

import React, { useEffect, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import {
  User,
  Phone,
  Mail,
  Lock,
  Check,
  Eye,
  EyeOff,
  Building2,
  ArrowLeft,
  ChevronDown,
} from 'lucide-react'
import Link from 'next/link'
import { useAuth } from '@/context/AuthContext'
import {
  register as registerApi,
  selectContext as selectContextApi,
  ensureBusinessProfile,
  type LoginContextOption,
  type RegisterPayload,
} from '@/services/authService'
import { ALL_DIAL_CODES } from '@/lib/centralAfricaData'
import { motion, AnimatePresence } from 'framer-motion'

type Step = 1 | 2 | 3 | 4
type Role = 'client' | 'freelancer' | null
type Phase = 'form' | 'signup-context' | 'login-context' | 'success'

function redirectForUser(userType: string): string {
  if (userType === 'ADMIN') return '/admin'
  if (userType === 'LIVREUR') return '/freelancer'
  return '/user'
}

export default function RegisterPage() {
  const { login } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()

  const [step, setStep] = useState<Step>(1)
  const [role, setRole] = useState<Role>(null)
  const [phase, setPhase] = useState<Phase>('form')
  const [completedSteps, setCompletedSteps] = useState<number[]>([])
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [showPassword, setShowPassword] = useState(false)
  const [isRegistering, setIsRegistering] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [profileWarning, setProfileWarning] = useState<string | null>(null)

  const [phoneDialCode, setPhoneDialCode] = useState('+237')
  const [showDialDropdown, setShowDialDropdown] = useState(false)
  const dialDropdownRef = React.useRef<HTMLDivElement>(null)

  const [formData, setFormData] = useState({
    nom: '',
    prenom: '',
    telephone: '',
    email: '',
    motDePasse: '',
    confirmerMotDePasse: '',
  })

  // Multi-context signup / login
  const [signUpSelectionToken, setSignUpSelectionToken] = useState<string | null>(null)
  const [contexts, setContexts] = useState<LoginContextOption[]>([])
  const [selectedContextId, setSelectedContextId] = useState<string | null>(null)
  const [loginSelectionToken, setLoginSelectionToken] = useState<string | null>(null)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dialDropdownRef.current && !dialDropdownRef.current.contains(e.target as Node)) {
        setShowDialDropdown(false)
      }
    }
    if (showDialDropdown) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showDialDropdown])

  useEffect(() => {
    const selectedCountry = ALL_DIAL_CODES.find((c) => c.dialCode === phoneDialCode)
    const maxDigits = selectedCountry ? selectedCountry.phoneDigits : 9
    if (formData.telephone.length > maxDigits) {
      setFormData((prev) => ({ ...prev, telephone: prev.telephone.slice(0, maxDigits) }))
    }
  }, [phoneDialCode, formData.telephone.length])

  useEffect(() => {
    try {
      const r = searchParams.get('role')
      if (r === 'livreur' || r === 'freelancer' || r === 'client') {
        setRole(r === 'client' ? 'client' : 'freelancer')
        setCompletedSteps([1])
        setStep(2)
      }
    } catch {
      /* ignore */
    }
  }, [searchParams])

  const updateField = (key: string, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }))
    if (fieldErrors[key]) setFieldErrors((prev) => ({ ...prev, [key]: '' }))
  }

  const selectClient = () => {
    setRole('client')
    setCompletedSteps([1])
    setStep(2)
  }

  const selectFreelancer = () => {
    setRole('freelancer')
    setCompletedSteps([1])
    setStep(2)
  }

  const goBack = () => {
    if (phase !== 'form') {
      setPhase('form')
      setError(null)
      return
    }
    if (step === 2) {
      setStep(1)
      setRole(null)
      setCompletedSteps([])
    }
  }

  const validateStep2 = () => {
    const errors: Record<string, string> = {}
    if (!formData.nom.trim()) errors.nom = 'Nom requis'
    if (!formData.prenom.trim()) errors.prenom = 'Prénom requis'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) errors.email = 'Email invalide'
    if (!formData.motDePasse || formData.motDePasse.length < 6) {
      errors.motDePasse = 'Mot de passe (6 caractères min.)'
    }
    if (formData.motDePasse !== formData.confirmerMotDePasse) {
      errors.confirmerMotDePasse = 'Les mots de passe ne correspondent pas'
    }
    const country = ALL_DIAL_CODES.find((c) => c.dialCode === phoneDialCode)
    const digits = country?.phoneDigits ?? 9
    if (!/^\d+$/.test(formData.telephone) || formData.telephone.length !== digits) {
      errors.telephone = `Téléphone : ${digits} chiffres`
    }
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const applySessionAndFinish = (session: Parameters<typeof login>[0], warning?: string) => {
    login(session)
    if (warning) setProfileWarning(warning)
    setPhase('success')
    setStep(4)
    setTimeout(() => {
      router.push(redirectForUser(session.userType))
    }, 1600)
  }

  const buildPayload = (extra?: Partial<RegisterPayload>): RegisterPayload => ({
    role: role === 'freelancer' ? 'freelancer' : 'client',
    firstName: formData.prenom.trim(),
    lastName: formData.nom.trim(),
    email: formData.email.trim(),
    password: formData.motDePasse,
    phone: `${phoneDialCode}${formData.telephone}`,
    ...extra,
  })

  const submitRegister = async (extra?: Partial<RegisterPayload>) => {
    setIsRegistering(true)
    setError(null)
    try {
      const result = await registerApi(buildPayload(extra))

      if ('needsSignUpContextSelection' in result && result.needsSignUpContextSelection) {
        setSignUpSelectionToken(result.selectionToken)
        setContexts(result.contexts)
        setSelectedContextId(result.contexts[0]?.contextId ?? null)
        setPhase('signup-context')
        return
      }

      if ('needsLoginContextSelection' in result && result.needsLoginContextSelection) {
        setLoginSelectionToken(result.selectionToken)
        setContexts(result.contexts)
        setSelectedContextId(result.contexts[0]?.contextId ?? null)
        setPhase('login-context')
        return
      }

      if ('session' in result && result.session) {
        applySessionAndFinish(result.session, result.profileWarning)
        return
      }

      setError('Réponse inscription inattendue.')
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de l’inscription')
    } finally {
      setIsRegistering(false)
    }
  }

  const goNext = async () => {
    if (step !== 2 || !role) return
    if (!validateStep2()) return
    setCompletedSteps([1, 2])
    await submitRegister()
  }

  const confirmSignUpContext = async () => {
    if (!signUpSelectionToken || !selectedContextId) return
    const ctx = contexts.find((c) => c.contextId === selectedContextId)
    await submitRegister({
      signUpSelectionToken,
      contextId: selectedContextId,
      tenantId: ctx?.tenantId,
      organizationId: ctx?.organizationId,
    })
  }

  const confirmLoginContext = async () => {
    if (!loginSelectionToken || !selectedContextId) return
    setIsRegistering(true)
    setError(null)
    try {
      let session = await selectContextApi({
        selectionToken: loginSelectionToken,
        contextId: selectedContextId,
      })
      session = {
        ...session,
        firstName: formData.prenom || session.firstName,
        lastName: formData.nom || session.lastName,
        email: formData.email || session.email,
        phone: `${phoneDialCode}${formData.telephone}` || session.phone,
        userType: role === 'freelancer' ? 'LIVREUR' : 'CLIENT',
      }

      try {
        const profile = await ensureBusinessProfile({
          role: role === 'freelancer' ? 'freelancer' : 'client',
          accessToken: session.token,
          tenantId: session.tenantId,
        })
        session = {
          ...session,
          clientId: profile.clientId || session.clientId,
          deliveryPersonId: profile.deliveryPersonId || session.deliveryPersonId,
          actorId: profile.actorId || session.actorId,
          tenantId: profile.tenantId || session.tenantId,
        }
      } catch (profileErr: any) {
        applySessionAndFinish(session, profileErr?.message)
        return
      }

      applySessionAndFinish(session)
    } catch (err: any) {
      setError(err?.message || 'Impossible de sélectionner le contexte')
    } finally {
      setIsRegistering(false)
    }
  }

  const totalSteps = 2

  return (
    <div className="min-h-screen relative flex flex-col bg-gradient-to-br from-muted via-background to-secondary dark:from-background dark:via-background dark:to-orange-950/30">
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>

      <main className="flex-1 flex items-center justify-center p-4 py-10">
        <div className="w-full max-w-md space-y-5">
          {/* Step 1 — rôle */}
          {step === 1 && phase === 'form' && (
            <div className="w-full space-y-5 py-4">
              <div className="flex flex-col items-center gap-3">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-10 h-10 bg-[#e67e22] rounded-xl flex items-center justify-center shadow-md">
                    <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                  </div>
                  <span className="text-2xl font-bold text-foreground tracking-tight">
                    TiiB<span className="text-[#e67e22]">n</span>Tick
                  </span>
                </div>
                <div className="text-center">
                  <h1 className="text-xl md:text-2xl font-bold text-foreground mb-1">Créer un compte</h1>
                  <p className="text-sm text-muted-foreground">Choisissez votre profil pour commencer</p>
                </div>
              </div>

              <div className="space-y-3">
                <button onClick={selectClient} className="w-full text-left group" type="button">
                  <div className="relative overflow-hidden rounded-xl border-2 border-border bg-card transition-all duration-200 group-hover:border-[#e67e22] group-hover:shadow-md group-active:scale-[0.99] p-4 flex items-center gap-4">
                    <div className="flex-shrink-0 w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                      <User className="w-6 h-6 text-[#d35400]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="font-bold text-foreground text-base block">User</span>
                      <span className="text-xs text-muted-foreground">Envoyer et recevoir des colis</span>
                    </div>
                  </div>
                </button>

                <button onClick={selectFreelancer} className="w-full text-left group" type="button">
                  <div className="relative overflow-hidden rounded-xl border-2 border-border bg-card transition-all duration-200 group-hover:border-[#e67e22] group-hover:shadow-md group-active:scale-[0.99] p-4 flex items-center gap-4">
                    <div className="flex-shrink-0 w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Building2 className="w-6 h-6 text-[#d35400]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="font-bold text-foreground text-base block">Livreur Freelancer</span>
                      <span className="text-xs text-muted-foreground">Accepter des courses et livrer</span>
                    </div>
                  </div>
                </button>
              </div>

              <p className="text-center text-sm text-muted-foreground pt-2">
                Déjà un compte ?{' '}
                <Link href="/connexion" className="text-orange-600 font-semibold hover:underline">
                  Se connecter
                </Link>
              </p>
            </div>
          )}

          {/* Indicators */}
          {step > 1 && step < 4 && phase === 'form' && (
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center justify-center gap-0">
                {Array.from({ length: totalSteps }).map((_, i) => (
                  <div key={i + 1} className="flex items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center border-2 border-orange-500 ${
                        completedSteps.includes(i + 1) || step === i + 1 ? 'bg-orange-500' : 'bg-card'
                      }`}
                    >
                      {completedSteps.includes(i + 1) ? (
                        <Check className="w-4 h-4 text-white" />
                      ) : (
                        <span className={`font-bold text-sm ${step === i + 1 ? 'text-white' : 'text-orange-500'}`}>
                          {i + 1}
                        </span>
                      )}
                    </div>
                    {i < totalSteps - 1 && (
                      <div className={`w-6 h-1 ${completedSteps.includes(i + 1) ? 'bg-orange-500' : 'bg-card'}`} />
                    )}
                  </div>
                ))}
              </div>
              <h2 className="text-base font-medium text-foreground text-center">
                {role === 'freelancer' ? 'Livreur Freelancer' : 'User'} — informations
              </h2>
            </div>
          )}

          <AnimatePresence mode="wait">
            {/* Step 2 — form */}
            {step === 2 && phase === 'form' && (
              <motion.div key="form" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <Card className="border-2 border-border">
                  <CardContent className="p-4 md:p-6 space-y-3 md:space-y-4">
                    {error && (
                      <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm rounded-lg">
                        {error}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Nom</Label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-500" />
                          <Input
                            className={`pl-9 ${fieldErrors.nom ? 'border-red-500' : ''}`}
                            value={formData.nom}
                            onChange={(e) => updateField('nom', e.target.value)}
                            placeholder="Votre nom"
                          />
                        </div>
                        {fieldErrors.nom && <p className="text-red-500 text-xs">{fieldErrors.nom}</p>}
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Prénom</Label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-500" />
                          <Input
                            className={`pl-9 ${fieldErrors.prenom ? 'border-red-500' : ''}`}
                            value={formData.prenom}
                            onChange={(e) => updateField('prenom', e.target.value)}
                            placeholder="Votre prénom"
                          />
                        </div>
                        {fieldErrors.prenom && <p className="text-red-500 text-xs">{fieldErrors.prenom}</p>}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Téléphone</Label>
                      <div className="flex gap-2">
                        <div className="relative" ref={dialDropdownRef}>
                          <button
                            type="button"
                            onClick={() => setShowDialDropdown((v) => !v)}
                            className="h-10 px-3 rounded-md border border-border bg-card flex items-center gap-1 text-sm"
                          >
                            {phoneDialCode}
                            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                          </button>
                          {showDialDropdown && (
                            <div className="absolute z-20 mt-1 w-40 max-h-48 overflow-y-auto rounded-md border border-border bg-card shadow-lg">
                              {ALL_DIAL_CODES.map((c) => (
                                <button
                                  key={c.dialCode + c.key}
                                  type="button"
                                  className="w-full text-left px-3 py-2 text-sm hover:bg-muted"
                                  onClick={() => {
                                    setPhoneDialCode(c.dialCode)
                                    setShowDialDropdown(false)
                                  }}
                                >
                                  {c.flag} {c.dialCode}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="relative flex-1">
                          <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-500" />
                          <Input
                            className={`pl-9 ${fieldErrors.telephone ? 'border-red-500' : ''}`}
                            value={formData.telephone}
                            onChange={(e) => updateField('telephone', e.target.value.replace(/\D/g, ''))}
                            placeholder="699123456"
                          />
                        </div>
                      </div>
                      {fieldErrors.telephone && <p className="text-red-500 text-xs">{fieldErrors.telephone}</p>}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Email</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-500" />
                        <Input
                          type="email"
                          className={`pl-9 ${fieldErrors.email ? 'border-red-500' : ''}`}
                          value={formData.email}
                          onChange={(e) => updateField('email', e.target.value)}
                          placeholder="votre@email.com"
                        />
                      </div>
                      {fieldErrors.email && <p className="text-red-500 text-xs">{fieldErrors.email}</p>}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Mot de passe</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-500" />
                        <Input
                          type={showPassword ? 'text' : 'password'}
                          className={`pl-9 pr-10 ${fieldErrors.motDePasse ? 'border-red-500' : ''}`}
                          value={formData.motDePasse}
                          onChange={(e) => updateField('motDePasse', e.target.value)}
                        />
                        <button
                          type="button"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                          onClick={() => setShowPassword((v) => !v)}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {fieldErrors.motDePasse && <p className="text-red-500 text-xs">{fieldErrors.motDePasse}</p>}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Confirmer le mot de passe</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-orange-500" />
                        <Input
                          type={showPassword ? 'text' : 'password'}
                          className={`pl-9 ${fieldErrors.confirmerMotDePasse ? 'border-red-500' : ''}`}
                          value={formData.confirmerMotDePasse}
                          onChange={(e) => updateField('confirmerMotDePasse', e.target.value)}
                        />
                      </div>
                      {fieldErrors.confirmerMotDePasse && (
                        <p className="text-red-500 text-xs">{fieldErrors.confirmerMotDePasse}</p>
                      )}
                    </div>

                    <div className="flex gap-2 pt-3">
                      <Button variant="outline" className="flex-1 border-orange-500 text-orange-500" onClick={goBack}>
                        Précédent
                      </Button>
                      <Button
                        className="flex-1 bg-orange-500 hover:bg-orange-600"
                        onClick={goNext}
                        disabled={isRegistering}
                      >
                        {isRegistering ? 'Création…' : "S'inscrire"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Multi-context signup */}
            {(phase === 'signup-context' || phase === 'login-context') && (
              <motion.div key="ctx" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <Card className="border-2 border-border">
                  <CardContent className="p-6 space-y-4">
                    <div className="text-center">
                      <h2 className="text-lg font-bold text-foreground">
                        {phase === 'signup-context' ? 'Choisir un contexte d’inscription' : 'Choisir un espace'}
                      </h2>
                      <p className="text-sm text-muted-foreground mt-1">
                        Plusieurs organisations sont disponibles
                      </p>
                    </div>

                    {error && (
                      <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 text-red-600 text-sm rounded-lg">
                        {error}
                      </div>
                    )}

                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {contexts.map((ctx) => {
                        const active = selectedContextId === ctx.contextId
                        return (
                          <button
                            key={ctx.contextId}
                            type="button"
                            onClick={() => setSelectedContextId(ctx.contextId)}
                            className={`w-full text-left rounded-xl border-2 p-4 flex items-start gap-3 transition-all ${
                              active ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/40'
                            }`}
                          >
                            <div
                              className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                                active ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'
                              }`}
                            >
                              {active ? <Check className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-foreground truncate">{ctx.label}</p>
                              <p className="text-xs text-muted-foreground truncate">
                                {ctx.organizationCode || ctx.tenantId?.slice(0, 8) || ctx.contextId.slice(0, 12)}
                              </p>
                            </div>
                          </button>
                        )
                      })}
                    </div>

                    <div className="flex gap-2 pt-2">
                      <Button variant="outline" className="flex-1" onClick={goBack} disabled={isRegistering}>
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        Retour
                      </Button>
                      <Button
                        className="flex-[1.4] bg-orange-500 hover:bg-orange-600"
                        disabled={isRegistering || !selectedContextId}
                        onClick={phase === 'signup-context' ? confirmSignUpContext : confirmLoginContext}
                      >
                        {isRegistering ? 'Validation…' : 'Continuer'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Success */}
            {phase === 'success' && (
              <motion.div key="ok" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
                <Card className="border-2 border-border overflow-hidden shadow-xl">
                  <CardContent className="p-8 flex flex-col items-center text-center space-y-5">
                    <div className="bg-primary/15 dark:bg-orange-900/40 rounded-full p-6 text-orange-500">
                      <Check className="h-14 w-14 stroke-[3px]" />
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-2xl font-bold text-foreground">Compte créé !</h2>
                      <p className="text-muted-foreground text-sm max-w-sm">
                        {role === 'freelancer'
                          ? 'Votre identité est prête. Le dossier livreur pourra être complété ensuite (KYC / zones).'
                          : 'Votre compte User est prêt. Redirection en cours…'}
                      </p>
                      {profileWarning && (
                        <p className="text-amber-600 dark:text-amber-400 text-xs mt-2">{profileWarning}</p>
                      )}
                    </div>
                    <Button
                      className="w-full max-w-sm bg-orange-500 hover:bg-orange-600"
                      onClick={() => router.push(role === 'freelancer' ? '/freelancer' : '/user')}
                    >
                      Continuer
                    </Button>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      <footer className="p-4 border-t border-border">
        <p className="text-center text-xs text-muted-foreground">
          Vous avez déjà un compte ?{' '}
          <Link href="/connexion" className="text-orange-500 font-semibold hover:underline">
            Se connecter
          </Link>
        </p>
      </footer>
    </div>
  )
}
