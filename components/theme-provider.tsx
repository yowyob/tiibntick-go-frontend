'use client'

import * as React from 'react'
import {
  ThemeProvider as NextThemesProvider,
  type ThemeProviderProps,
} from 'next-themes'
import { useEffect } from 'react'
import { useTheme } from 'next-themes'

function CookieSync() {
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    try {
      if (typeof document !== 'undefined' && resolvedTheme) {
        document.cookie = `theme=${resolvedTheme}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`
      }
    } catch {
      // ignore
    }
  }, [resolvedTheme])

  return null
}

function ThemeReady() {
  useEffect(() => {
    const root = document.documentElement
    // Allow one paint without transitions, then enable smooth theme switches
    const id = requestAnimationFrame(() => {
      root.classList.add('theme-ready')
    })
    return () => {
      cancelAnimationFrame(id)
      root.classList.remove('theme-ready')
    }
  }, [])

  return null
}

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  const defaults: Partial<ThemeProviderProps> = {
    attribute: 'class',
    enableSystem: true,
    defaultTheme: 'system',
    disableTransitionOnChange: false,
  }

  return (
    <NextThemesProvider {...defaults} {...props}>
      <CookieSync />
      <ThemeReady />
      {children}
    </NextThemesProvider>
  )
}
