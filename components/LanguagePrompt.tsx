'use client'

import { useState } from 'react'
import { Globe } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { useI18n } from '@/context/I18nContext'
import { LANGUAGE_LABELS } from '@/lib/i18n/config'

/**
 * Asked once, at the very first visit (no language cookie yet): « Choose your language ». The answer is kept in
 * the cookie, then saved on the account as soon as the visitor signs in or creates a profile.
 * A signed-in person already has their account language and is never asked.
 */
export default function LanguagePrompt({ firstVisit }: { firstVisit: boolean }) {
  const { user } = useAuth()
  const { language, languages, setLanguage, t } = useI18n()
  const [open, setOpen] = useState(firstVisit)
  if (!open || user) return null

  const choose = (code: (typeof languages)[number]) => {
    setLanguage(code)
    setOpen(false)
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) setOpen(false) }}>
      <DialogContent className="max-w-sm" aria-describedby="language-prompt-description">
        <DialogHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-orange-100 text-orange-600">
            <Globe className="h-6 w-6" aria-hidden="true" />
          </div>
          <DialogTitle className="text-center">{t('language.first_visit.title')}</DialogTitle>
          <DialogDescription id="language-prompt-description" className="text-center">
            {t('language.first_visit.subtitle')}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {languages.map((code) => (
            <Button
              key={code} type="button" lang={code} variant={code === language ? 'default' : 'outline'}
              className={`h-12 ${code === language ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white' : ''}`}
              onClick={() => choose(code)}
            >
              {LANGUAGE_LABELS[code]}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
