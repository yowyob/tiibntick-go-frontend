'use client'

import { Globe } from 'lucide-react'
import { useI18n } from '@/context/I18nContext'
import { LANGUAGE_LABELS } from '@/lib/i18n/config'

/**
 * Two-way fr/en switch. Changing it re-renders every screen at once (no reload) and, for a signed-in user,
 * is saved on the account so it follows them on every device and in their notifications.
 */
export default function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { language, languages, setLanguage, t } = useI18n()
  return (
    <div
      role="group"
      aria-label={t('language.switcher.label')}
      className={`inline-flex items-center gap-1 rounded-full border border-border bg-background/80 p-0.5 text-xs ${className}`}
    >
      <Globe className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
      {languages.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={language === code}
          onClick={() => setLanguage(code)}
          className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
            language === code ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {LANGUAGE_LABELS[code]}
        </button>
      ))}
    </div>
  )
}
