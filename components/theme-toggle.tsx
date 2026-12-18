'use client'

import { useT } from '@/context/I18nContext'
import { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { Moon, Sun } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type ThemeToggleProps = {
  className?: string
  size?: 'sm' | 'default' | 'icon'
}

export function ThemeToggle({ className, size = 'icon' }: ThemeToggleProps) {
  const tr = useT()
  const t = useT()
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const isDark = resolvedTheme === 'dark'

  const toggle = () => {
    setTheme(isDark ? 'light' : 'dark')
  }

  if (!mounted) {
    return (
      <Button
        type="button"
        variant="ghost"
        size={size === 'icon' ? 'icon' : size}
        className={cn('relative shrink-0 text-muted-foreground', className)}
        aria-label={t('theme_toggle.changer_de_theme')}
        // Pas d'attribut `disabled` ici : le navigateur restaure l'état des champs au rechargement et le retire avant
        // l'hydratation, ce qui provoque un avertissement. Le bouton est simplement inerte jusqu'au montage.
        aria-disabled
        tabIndex={-1}
        data-pending
        suppressHydrationWarning
      >
        <Sun className="pointer-events-none h-5 w-5 opacity-40" />
      </Button>
    )
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size={size === 'icon' ? 'icon' : size}
      onClick={toggle}
      aria-label={isDark ? tr('theme_toggle.passer_en_mode_clair') : tr('theme_toggle.passer_en_mode_sombre')}
      className={cn(
        'relative shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent hover:border-border',
        className
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={isDark ? 'moon' : 'sun'}
          initial={{ opacity: 0, rotate: -40, scale: 0.7 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: 40, scale: 0.7 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="inline-flex"
        >
          {isDark ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
        </motion.span>
      </AnimatePresence>
    </Button>
  )
}

export default ThemeToggle
