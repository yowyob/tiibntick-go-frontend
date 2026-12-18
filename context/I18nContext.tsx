'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import axiosInstance from '@/lib/axios'
import { useAuth } from '@/context/AuthContext'
import {
  LANGUAGES,
  LANGUAGE_COOKIE,
  LANGUAGE_COOKIE_MAX_AGE,
  toLanguage,
  type Language,
} from '@/lib/i18n/config'
import { loadEmbedded } from '@/lib/i18n/embedded'
import { setGlobalTranslator } from '@/lib/i18n/global'
import { createTranslator, mergeBundles, APP_NAMESPACES, type Bundle, type Translator } from '@/lib/i18n/messages'

type I18nValue = {
  language: Language
  languages: readonly Language[]
  t: Translator
  /** Switches at once (no reload); remembers the choice in a cookie and, when signed in, on the account. */
  setLanguage: (language: Language) => void
}

const I18nContext = createContext<I18nValue | null>(null)

const reported = new Set<string>()
function reportMissing(key: string) {
  if (process.env.NODE_ENV !== 'production' && !reported.has(key)) {
    reported.add(key)
    console.warn(`[i18n] missing translation: ${key}`)
  }
}

function writeCookie(language: Language) {
  try {
    document.cookie = `${LANGUAGE_COOKIE}=${language}; path=/; max-age=${LANGUAGE_COOKIE_MAX_AGE}; samesite=lax`
  } catch {
    /* cookies blocked: the choice still holds for this session */
  }
}

async function fetchCoreBundle(language: Language): Promise<Bundle | null> {
  try {
    const res = await axiosInstance.get(`/api/v1/i18n/bundles/${language}`, {
      params: { ns: APP_NAMESPACES.join(',') },
      timeout: 8000,
    })
    return (res.data?.namespaces as Bundle) ?? null
  } catch {
    return null // offline or Core down: the embedded texts are enough
  }
}

export function I18nProvider({
  initialLanguage,
  initialBundle,
  children,
}: {
  initialLanguage: Language
  initialBundle: Bundle
  children: React.ReactNode
}) {
  const { user } = useAuth()
  const [language, setLanguageState] = useState<Language>(initialLanguage)
  const [embedded, setEmbedded] = useState<Bundle>(initialBundle)
  const [core, setCore] = useState<Bundle | null>(null)
  /** French is the safety net for a key not yet translated in the reader's language. */
  const [frenchFallback, setFrenchFallback] = useState<Bundle | null>(null)
  const languageRef = useRef(language)
  languageRef.current = language
  const userIdRef = useRef<string | null>(null)

  // Load the embedded texts of the active language (instant: it is a local chunk) and the French net.
  useEffect(() => {
    let cancelled = false
    void loadEmbedded(language).then((b) => {
      if (!cancelled) setEmbedded(b)
    })
    if (language !== 'fr') {
      void loadEmbedded('fr').then((b) => {
        if (!cancelled) setFrenchFallback(b)
      })
    } else {
      setFrenchFallback(null)
    }
    return () => {
      cancelled = true
    }
  }, [language])

  // Refine with the Core catalog (admin-editable texts). The browser revalidates it with the ETag.
  useEffect(() => {
    let cancelled = false
    setCore(null)
    void fetchCoreBundle(language).then((b) => {
      if (!cancelled) setCore(b)
    })
    return () => {
      cancelled = true
    }
  }, [language])

  // Keep the document and the cookie in step with the language.
  useEffect(() => {
    document.documentElement.lang = language
    writeCookie(language)
  }, [language])

  const persist = useCallback((next: Language) => {
    void axiosInstance.put('/api/v1/me/language', { language: next }).catch(() => {
      /* the cookie keeps the choice; it will be saved on the account at the next switch or sign-in */
    })
  }, [])

  // Sign-in: the account language wins over the browser's. A brand-new account keeps the language the visitor
  // was already reading (saved as "detected", never overriding a later explicit choice).
  useEffect(() => {
    const id = user?.id ?? null
    if (!id || userIdRef.current === id) return
    userIdRef.current = id
    void (async () => {
      try {
        const res = await axiosInstance.get('/api/v1/me/language', { validateStatus: (s) => s === 200 || s === 404 })
        const stored = res.status === 200 ? toLanguage(res.data?.data?.language) : null
        if (stored) {
          if (stored !== languageRef.current) setLanguageState(stored)
        } else {
          await axiosInstance.put('/api/v1/me/language', { language: languageRef.current, ifUnset: true })
        }
      } catch {
        /* offline: keep the current language */
      }
    })()
  }, [user?.id])
  useEffect(() => {
    if (!user) userIdRef.current = null
  }, [user])

  const setLanguage = useCallback(
    (next: Language) => {
      if (!LANGUAGES.includes(next) || next === languageRef.current) return
      setLanguageState(next)
      writeCookie(next)
      if (userIdRef.current) persist(next)
    },
    [persist],
  )

  const t = useMemo(
    () => createTranslator(language, mergeBundles(embedded, core), frenchFallback, reportMissing),
    [language, embedded, core, frenchFallback],
  )

  setGlobalTranslator(t)

  const value = useMemo<I18nValue>(() => ({ language, languages: LANGUAGES, t, setLanguage }), [language, t, setLanguage])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>')
  return ctx
}

/** In a component: `const t = useT()`, then call `t` with a catalog key and, optionally, its parameters. */
export function useT(): Translator {
  return useI18n().t
}
