'use client'
import { ThemeToggle } from '@/components/theme-toggle'

import React, { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Mail, Lock, Eye, EyeOff, Building2, ArrowLeft, Check } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import {
  login as loginApi,
  selectContext as selectContextApi,
  type LoginContextOption,
} from '@/services/authService'
import { motion, AnimatePresence } from 'framer-motion'

function redirectForUser(userType: string): string {
  if (userType === 'ADMIN') return '/admin'
  if (userType === 'LIVREUR') return '/freelancer'
  return '/user'
}

export default function LoginPage() {
  const router = useRouter()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [selectionToken, setSelectionToken] = useState<string | null>(null)
  const [contexts, setContexts] = useState<LoginContextOption[]>([])
  const [selectedContextId, setSelectedContextId] = useState<string | null>(null)

  const applySession = (session: Parameters<typeof login>[0]) => {
    login(session)
    router.push(redirectForUser(session.userType))
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)

    try {
      const result = await loginApi(email, password)
      if (result.needsContextSelection) {
        setSelectionToken(result.selectionToken)
        setContexts(result.contexts)
        setSelectedContextId(result.contexts[0]?.contextId ?? null)
        return
      }
      applySession(result.session)
    } catch (err: any) {
      setError(err?.message || 'Email ou mot de passe incorrect')
    } finally {
      setIsLoading(false)
    }
  }

  const handleSelectContext = async () => {
    if (!selectionToken || !selectedContextId) return
    setIsLoading(true)
    setError(null)
    try {
      const session = await selectContextApi({
        selectionToken,
        contextId: selectedContextId,
      })
      applySession(session)
    } catch (err: any) {
      setError(err?.message || 'Impossible de sélectionner ce contexte')
    } finally {
      setIsLoading(false)
    }
  }

  const backToCredentials = () => {
    setSelectionToken(null)
    setContexts([])
    setSelectedContextId(null)
    setError(null)
  }

  return (
    <div className="min-h-screen relative flex flex-col bg-gradient-to-br from-muted via-background to-secondary dark:from-background dark:via-background dark:to-orange-950/30 items-center justify-center p-4">
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-full max-w-md space-y-6"
      >
        <div className="flex flex-col items-center gap-3">
          <Link href="/" className="flex items-center gap-2 mb-1 group">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center shadow-md transition-transform group-hover:scale-105">
              <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
                />
              </svg>
            </div>
            <span className="text-3xl font-bold text-foreground tracking-tight">
              TiiB<span className="text-primary">n</span>Tick
            </span>
          </Link>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-foreground mb-1">
              {selectionToken ? 'Choisir un contexte' : 'Bienvenue'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {selectionToken
                ? 'Plusieurs espaces sont liés à ce compte'
                : 'Connectez-vous à votre compte'}
            </p>
          </div>
        </div>

        <Card className="border-2 border-border shadow-sm rounded-2xl overflow-hidden bg-card">
          <CardContent className="p-6 md:p-8">
            <AnimatePresence mode="wait">
              {!selectionToken ? (
                <motion.form
                  key="credentials"
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  onSubmit={handleLogin}
                  className="space-y-5"
                >
                  {error && (
                    <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm rounded-lg">
                      {error}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label className="text-foreground/90 text-sm font-medium">Adresse email</Label>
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
                      <Label className="text-foreground/90 text-sm font-medium">Mot de passe</Label>
                      <Link
                        href="/mot-de-passe-oublie"
                        className="text-sm text-primary hover:text-orange-700 font-medium hover:underline"
                      >
                        Oublié ?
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
                        aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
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
                    className="w-full bg-primary hover:bg-orange-700 text-white h-12 rounded-xl text-base font-semibold shadow-md transition-all active:scale-[0.98] mt-4"
                  >
                    {isLoading ? (
                      <div className="flex items-center gap-2">
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Connexion en cours...
                      </div>
                    ) : (
                      'Se connecter'
                    )}
                  </Button>
                </motion.form>
              ) : (
                <motion.div
                  key="contexts"
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  className="space-y-4"
                >
                  {error && (
                    <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm rounded-lg">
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
                      Retour
                    </Button>
                    <Button
                      type="button"
                      onClick={handleSelectContext}
                      disabled={isLoading || !selectedContextId}
                      className="flex-[1.4] bg-primary hover:bg-orange-700 text-white h-12 rounded-xl font-semibold"
                    >
                      {isLoading ? 'Validation...' : 'Continuer'}
                    </Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </CardContent>
        </Card>

        {!selectionToken && (
          <p className="text-center text-sm text-muted-foreground">
            Pas encore de compte ?{' '}
            <Link href="/inscription" className="text-primary font-bold hover:underline">
              S&apos;inscrire
            </Link>
          </p>
        )}
      </motion.div>
    </div>
  )
}
