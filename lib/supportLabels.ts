import { translate } from '@/lib/i18n/global'

/** « PENDING_AGENCY_ASSIGNMENT » → « Pending agency assignment » : dernier recours pour un code que l'écran ne connaît pas encore. */
const plain = (code: string) => code.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())

function label(group: string, code: string | null | undefined): string {
  if (!code) return '—'
  const key = `support.label.${group}.${code.toLowerCase()}`
  const text = translate(key)
  return text && text !== key ? text : plain(code)
}

export const incidentStatusLabel = (code?: string | null) => label('incident_status', code)
export const incidentSeverityLabel = (code?: string | null) => label('severity', code)
export const incidentEventLabel = (code?: string | null) => label('incident_event', code)
export const disputeStatusLabel = (code?: string | null) => label('dispute_status', code)
export const disputePriorityLabel = (code?: string | null) => label('priority', code)
export const disputeCategoryLabel = (code?: string | null) => label('dispute_category', code)
