import { translate } from '@/lib/i18n/global'
import { coreInstantToIso } from '@/lib/coreDates'

/** Format de date et de nombre de la langue active (clé `format.locale` : « fr-FR », « en-GB »…). */
export function appLocale(): string {
  const key = 'format.locale'
  const tag = translate(key)
  return tag && tag !== key ? tag : 'fr-FR'
}

function toDate(v: unknown): Date | null {
  const iso = coreInstantToIso(v)
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Date et heure d'un instant du Core (secondes, millisecondes ou texte ISO), dans la langue active ; « — » si absent ou illisible. */
export function formatDateTime(v: unknown): string {
  const d = toDate(v)
  return d ? d.toLocaleString(appLocale()) : '—'
}

/** Date seule, même règle. */
export function formatDate(v: unknown): string {
  const d = toDate(v)
  return d ? d.toLocaleDateString(appLocale()) : '—'
}
