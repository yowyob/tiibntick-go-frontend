'use client'
import { useT } from '@/context/I18nContext'

import React, { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/button'
import { Mail, ArrowLeft, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { forgotPassword, issuePasswordReset } from '@/services/authService'

export default function ForgotPasswordPage() {
  const tr = useT()
  const t = useT()
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Plusieurs comptes pour cet email : l'utilisateur choisit lequel réinitialiser.
  const [choice, setChoice] = useState<{
    selectionToken: string
    contexts: { contextId: string; label: string }[]
  } | null>(null)

  const handlePick = async (contextId: string) => {
    if (!choice) return
    setIsLoading(true)
    setError(null)
    try {
      await issuePasswordReset(choice.selectionToken, contextId)
      setChoice(null)
      setSent(true)
    } catch (err: any) {
      setError(err?.message || tr('mot_de_passe_oublie.impossible_d_envoyer_le_lien'))
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)
    try {
      const result = await forgotPassword(email.trim())
      if ('needsContextSelection' in result) {
        setChoice({ selectionToken: result.selectionToken, contexts: result.contexts })
      } else {
        setSent(true)
      }
    } catch (err: any) {
      setError(err?.message || tr('mot_de_passe_oublie.impossible_d_envoyer_le_lien_2'))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AuthLayout>
            <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md space-y-6"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="text-center">
            <h1 className="font-serif text-[36px] leading-[1.05] text-ink mb-1">{t('mot_de_passe_oublie.mot_de_passe_oublie')}</h1>
            <p className="text-sm text-muted-foreground">{t('mot_de_passe_oublie.recevez_un_lien_de_reinitialisation')}</p>
          </div>
        </div>

        <Card className="border border-line shadow-none rounded-xl overflow-hidden bg-panel">
          <CardContent className="p-6 md:p-8">
            {sent ? (
              <div className="text-center space-y-4 py-4">
                <CheckCircle2 className="w-14 h-14 text-green-500 mx-auto" />
                <p className="text-foreground/90">
                  {t('mot_de_passe_oublie.si_un_compte_existe_pour')} <strong>{email}</strong>{t('mot_de_passe_oublie.un_lien_de_reinitialisation_a')}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t('mot_de_passe_oublie.vous_avez_deja_recu_un')}{' '}
                  <Link href="/reset-password" className="text-primary font-semibold hover:underline">
                    {t('mot_de_passe_oublie.choisir_un_nouveau_mot_de')}
                  </Link>
                </p>
                <Link href="/login" className="inline-flex items-center gap-2 text-primary font-semibold hover:underline">
                  <ArrowLeft className="w-4 h-4" /> {t('mot_de_passe_oublie.retour_a_la_connexion')}
                </Link>
              </div>
            ) : choice ? (
              <div className="space-y-3">
                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg">{error}</div>
                )}
                <p className="text-sm text-muted-foreground">
                  {t('mot_de_passe_oublie.plusieurs_comptes_correspondent_a_cette')}
                </p>
                {choice.contexts.map((c) => (
                  <Button
                    key={c.contextId}
                    type="button"
                    variant="outline"
                    disabled={isLoading}
                    onClick={() => handlePick(c.contextId)}
                    className="w-full h-12 rounded-xl justify-start font-semibold"
                  >
                    {c.label}
                  </Button>
                ))}
                <Button type="button" variant="ghost" onClick={() => setChoice(null)} className="w-full">
                  <ArrowLeft className="w-4 h-4 mr-2" /> {t('connexion.retour')}
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg">{error}</div>
                )}
                <div className="space-y-2">
                  <Label className="text-foreground/90 text-sm font-medium">{t('connexion.adresse_email')}</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-primary" />
                    <Input
                      type="email"
                      placeholder="votre@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="pl-10 h-12 rounded-xl"
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-12 rounded-xl font-semibold active:scale-[0.98]"
                >
                  {isLoading ? tr('mot_de_passe_oublie.envoi') : tr('mot_de_passe_oublie.envoyer_le_lien')}
                </Button>
                <Link href="/login" className="flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-primary">
                  <ArrowLeft className="w-4 h-4" /> {t('mot_de_passe_oublie.retour_a_la_connexion')}
                </Link>
              </form>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </AuthLayout>
  )
}
