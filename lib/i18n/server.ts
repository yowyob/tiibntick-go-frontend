import { cookies, headers } from 'next/headers'
import { LANGUAGE_COOKIE, resolveLanguage, type Language } from './config'
import { loadEmbedded } from './embedded'
import { createTranslator, type Translator } from './messages'

/** The language of the current request on the server: saved cookie → browser language → French. */
export async function getRequestLanguage(): Promise<Language> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()])
  return resolveLanguage({
    cookie: cookieStore.get(LANGUAGE_COOKIE)?.value ?? null,
    acceptLanguage: headerStore.get('accept-language'),
  })
}

/** True when the visitor has already chosen a language (the cookie exists): no need to ask again. */
export async function hasChosenLanguage(): Promise<boolean> {
  return (await cookies()).has(LANGUAGE_COOKIE)
}

/**
 * `t` for server code (route handlers, server helpers): the texts of the request's language, with French as the
 * safety net. Same catalog as the browser, read from the embedded bundles.
 */
export async function getServerTranslator(): Promise<Translator> {
  const language = await getRequestLanguage()
  const [bundle, fallback] = await Promise.all([loadEmbedded(language), language === 'fr' ? null : loadEmbedded('fr')])
  return createTranslator(language, bundle, fallback)
}
