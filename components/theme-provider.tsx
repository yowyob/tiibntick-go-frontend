'use client'

import { ThemeProvider as NextThemesProvider, type ThemeProviderProps, useTheme } from 'next-themes'
import { useEffect } from 'react'

/** Garde le cookie `theme` à jour : le serveur pose la bonne classe dès le premier affichage (pas de flash). */
function CookieSync() {
  const { resolvedTheme } = useTheme()
  useEffect(() => {
    if (!resolvedTheme) return
    document.cookie = `theme=${resolvedTheme}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`
  }, [resolvedTheme])
  return null
}

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    // `disableTransitionOnChange` : le changement de thème est instantané, sans animer tout le document.
    <NextThemesProvider attribute="class" enableSystem defaultTheme="system" disableTransitionOnChange {...props}>
      <CookieSync />
      {children}
    </NextThemesProvider>
  )
}
