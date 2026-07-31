'use client'
import { ThemeToggle } from '@/components/theme-toggle'

import React, { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Mail, ArrowLeft, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'
import { motion } from 'framer-motion'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)
    try {
      // Endpoint de reset à brancher quand l'API sera disponible
      await new Promise((r) => setTimeout(r, 800))
      setSent(true)
    } catch {
      setError('Impossible d\'envoyer le lien. Réessayez plus tard.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen relative flex flex-col bg-gradient-to-br from-muted via-background to-secondary dark:from-background dark:via-background dark:to-orange-950/30 items-center justify-center p-4">
      <div className="absolute top-4 right-4 z-10"><ThemeToggle /></div>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md space-y-6"
      >
        <div className="flex flex-col items-center gap-3">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center shadow-md">
              <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
            <span className="text-3xl font-bold text-foreground tracking-tight">
              TiiB<span className="text-primary">n</span>Tick
            </span>
          </Link>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-foreground mb-1">Mot de passe oublié</h1>
            <p className="text-sm text-muted-foreground">Recevez un lien de réinitialisation</p>
          </div>
        </div>

        <Card className="border-2 border-border shadow-sm rounded-2xl overflow-hidden bg-card">
          <CardContent className="p-6 md:p-8">
            {sent ? (
              <div className="text-center space-y-4 py-4">
                <CheckCircle2 className="w-14 h-14 text-green-500 mx-auto" />
                <p className="text-foreground/90">
                  Si un compte existe pour <strong>{email}</strong>, un lien de réinitialisation a été envoyé.
                </p>
                <Link href="/connexion" className="inline-flex items-center gap-2 text-primary font-semibold hover:underline">
                  <ArrowLeft className="w-4 h-4" /> Retour à la connexion
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg">{error}</div>
                )}
                <div className="space-y-2">
                  <Label className="text-foreground/90 text-sm font-medium">Adresse email</Label>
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
                  className="w-full bg-primary hover:bg-orange-700 text-white h-12 rounded-xl font-semibold active:scale-[0.98]"
                >
                  {isLoading ? 'Envoi…' : 'Envoyer le lien'}
                </Button>
                <Link href="/connexion" className="flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-primary">
                  <ArrowLeft className="w-4 h-4" /> Retour à la connexion
                </Link>
              </form>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}
