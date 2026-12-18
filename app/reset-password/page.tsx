'use client'
import { useT } from '@/context/I18nContext'

import React, { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/button'
import { Lock, KeyRound, ArrowLeft, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { resetPassword } from '@/services/authService'

function ResetPasswordForm() {
  const tr = useT()
  const t = useT()
  const params = useSearchParams()
  // Le jeton peut venir du lien reçu par email (?token= ou ?resetToken=) ou être collé à la main.
  const tokenFromUrl = params.get('token') || params.get('resetToken') || ''
  const [token, setToken] = useState(tokenFromUrl)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password.length < 6) {
      setError(tr('reinitialiser_mot_de_passe.mot_de_passe_6_caracteres'))
      return
    }
    if (password !== confirm) {
      setError(tr('reinitialiser_mot_de_passe.les_mots_de_passe_ne'))
      return
    }
    setIsLoading(true)
    try {
      await resetPassword(token.trim(), password)
      setDone(true)
    } catch (err: any) {
      setError(err?.message || tr('api.auth.reset_password.route.lien_invalide_ou_expire'))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Card className="border border-line shadow-none rounded-xl overflow-hidden bg-panel">
      <CardContent className="p-6 md:p-8">
        {done ? (
          <div className="text-center space-y-4 py-4">
            <CheckCircle2 className="w-14 h-14 text-green-500 mx-auto" />
            <p className="text-foreground/90">{t('reinitialiser_mot_de_passe.votre_mot_de_passe_a')}</p>
            <Link href="/login" className="inline-flex items-center gap-2 text-primary font-semibold hover:underline">
              {t('auth.yowauth.callback.se_connecter')}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg">{error}</div>
            )}
            {!tokenFromUrl && (
              <div className="space-y-2">
                <Label className="text-foreground/90 text-sm font-medium">{t('reinitialiser_mot_de_passe.jeton_de_reinitialisation')}</Label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-primary" />
                  <Input
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder={t('reinitialiser_mot_de_passe.collez_le_jeton_recu_par')}
                    required
                    className="pl-10 h-12 rounded-xl"
                  />
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label className="text-foreground/90 text-sm font-medium">{t('reinitialiser_mot_de_passe.nouveau_mot_de_passe')}</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-primary" />
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="pl-10 h-12 rounded-xl"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-foreground/90 text-sm font-medium">{t('reinitialiser_mot_de_passe.confirmer_le_mot_de_passe')}</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-primary" />
                <Input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  className="pl-10 h-12 rounded-xl"
                />
              </div>
            </div>
            <Button
              type="submit"
              disabled={isLoading || !token.trim()}
              className="w-full h-12 rounded-xl font-semibold active:scale-[0.98]"
            >
              {isLoading ? tr('reinitialiser_mot_de_passe.enregistrement') : tr('reinitialiser_mot_de_passe.changer_le_mot_de_passe')}
            </Button>
            <Link href="/login" className="flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-primary">
              <ArrowLeft className="w-4 h-4" /> {t('mot_de_passe_oublie.retour_a_la_connexion')}
            </Link>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

export default function ResetPasswordPage() {
  const t = useT()
  return (
    <AuthLayout>
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md space-y-6">
        <div className="text-center">
          <h1 className="font-serif text-[36px] leading-[1.05] text-ink mb-1">{t('reinitialiser_mot_de_passe.nouveau_mot_de_passe')}</h1>
          <p className="text-sm text-muted-foreground">{t('reinitialiser_mot_de_passe.choisissez_un_nouveau_mot_de')}</p>
        </div>
        <Suspense fallback={null}>
          <ResetPasswordForm />
        </Suspense>
      </motion.div>
    </AuthLayout>
  )
}
