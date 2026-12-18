import type { Language } from './config'
import type { Bundle } from './messages'

/**
 * The texts shipped with the app. They paint the first screen in the right language with no network, serve as
 * the offline fallback, and are what the Core catalog was seeded from; the Core bundle (editable by an admin
 * without a release) refines them at run time. Loaded per language so a visitor only downloads their own.
 */
export async function loadEmbedded(language: Language): Promise<Bundle> {
  return (language === 'en' ? (await import('@/locales/en.json')).default : (await import('@/locales/fr.json')).default) as Bundle
}
