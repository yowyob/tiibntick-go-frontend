'use client'

import { TriangleAlert } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useT } from '@/context/I18nContext'
import { errorText } from '@/lib/client/errors'

/**
 * Refus ou panne d'une requête, dit dans la langue de la personne : le message traduit du code du Core quand on le connaît,
 * sinon le message du serveur. Avec `onRetry`, c'est une lecture qu'on peut relancer ; sans, une écriture dont les saisies sont
 * restées à l'écran (rien n'est rejoué tout seul).
 */
export function CoreFailure({
  error, messageKey, onRetry, retrying, testId = 'core-failure',
}: {
  error: unknown
  /** Clé de traduction du message à montrer ; `null` = le message du serveur. */
  messageKey: string | null
  onRetry?: () => void
  retrying?: boolean
  testId?: string
}) {
  const t = useT()
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-bad/25 bg-bad/[0.05] px-3 py-2.5 text-[13px]" data-testid={testId}>
      <TriangleAlert size={16} className="mt-0.5 shrink-0 text-bad" aria-hidden />
      <p className="min-w-0 flex-1 break-words text-ink">{messageKey ? t(messageKey) : errorText(error, t('placechange.err.generic'))}</p>
      {onRetry && <Button type="button" size="sm" variant="outline" onClick={onRetry} loading={retrying}>{t('ui.states.error.retry')}</Button>}
    </div>
  )
}
