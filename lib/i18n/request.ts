import { LANGUAGE_COOKIE, resolveLanguage, toLanguage, type Language } from './config'

/**
 * The language to record on the account when a profile is created from a route handler: the one the form
 * sent explicitly, otherwise the language the visitor already chose (cookie), otherwise the browser's.
 */
export function creationLanguage(
  req: { headers: Headers; cookies: { get(name: string): { value: string } | undefined } },
  explicit?: unknown,
): Language {
  return (
    toLanguage(typeof explicit === 'string' ? explicit : null) ??
    resolveLanguage({
      cookie: req.cookies.get(LANGUAGE_COOKIE)?.value ?? null,
      acceptLanguage: req.headers.get('accept-language'),
    })
  )
}
