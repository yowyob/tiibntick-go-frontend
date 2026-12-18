'use client'

import { CheckCircle2, CloudOff, Lock, PackageX, RotateCw, SearchX, TriangleAlert, X } from 'lucide-react'
import type { ReactNode } from 'react'

import { useT } from '@/context/I18nContext'
import { errorStatus, errorText } from '@/lib/client/errors'
import type { QueryState } from '@/lib/client/use-query'
import { cn } from '@/lib/utils'
import { Button } from './button'
import { EmptyState, Notice, Skeleton } from './layout'

/*
 * Les états d'une lecture, les mêmes partout : squelette (chargement), erreur avec « Réessayer », vide, aucun résultat.
 * L'attente de plus de 5 secondes est traitée à part par <SlowLoader>, pour toute requête.
 */

/** Zone en cours de chargement : annoncée aux lecteurs d'écran, le dessin des squelettes restant décoratif. */
export function Loading({ children, className }: { children: ReactNode; className?: string }) {
  const tr = useT()
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{tr('ui.states.loading')}</span>
      {children}
    </div>
  )
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <Loading className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-xl border border-line bg-panel p-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-4 h-5 w-4/5" />
          <Skeleton className="mt-2 h-4 w-3/5" />
          <Skeleton className="mt-6 h-10 w-full" />
        </div>
      ))}
    </Loading>
  )
}

export function SkeletonLines({ lines = 4, className }: { lines?: number; className?: string }) {
  return (
    <Loading className={cn('space-y-3', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={['w-full', 'w-4/5', 'w-11/12', 'w-2/3'][i % 4]} />
      ))}
    </Loading>
  )
}

export function SkeletonForm({ fields = 4 }: { fields?: number }) {
  return (
    <Loading className="rounded-xl border border-line bg-panel p-5">
      <Skeleton className="h-4 w-40" />
      <div className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
    </Loading>
  )
}

/** Page entière en attente (route qui se charge). */
export function SkeletonPage() {
  return (
    <Loading className="mx-auto w-full max-w-5xl px-4 py-10">
      <Skeleton className="h-3 w-28" />
      <Skeleton className="mt-4 h-9 w-2/5" />
      <Skeleton className="mt-3 h-4 w-3/5" />
      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton className="mt-6 h-56 w-full" />
    </Loading>
  )
}

/** Échec d'une lecture : ce qui s'est passé, le message du serveur, et le moyen de réessayer. */
export function ErrorState({ error, onRetry, retrying, note }: { error: unknown; onRetry?: () => void; retrying?: boolean; note?: ReactNode }) {
  const tr = useT()
  const status = errorStatus(error)
  const kind = status === 403 ? 'forbidden' : status === 404 ? 'missing' : status === 0 || (status ?? 0) >= 502 ? 'offline' : 'generic'
  const Icon = { forbidden: Lock, missing: PackageX, offline: CloudOff, generic: TriangleAlert }[kind]
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-bad/25 bg-bad/[0.05] px-4 py-3.5">
      <Icon size={17} className="mt-0.5 shrink-0 text-bad" aria-hidden />
      <div className="min-w-0 flex-1 text-[13.5px] leading-relaxed">
        <p className="font-medium text-ink">{tr(`ui.states.error.${kind}`)}</p>
        <p className="mt-0.5 break-words text-mute">{errorText(error)}</p>
        {note && <div className="mt-2 text-mute">{note}</div>}
      </div>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry} loading={retrying}>
          {!retrying && <RotateCw />}
          {tr('ui.states.error.retry')}
        </Button>
      )}
    </div>
  )
}

/** Rechargement en échec alors que d'anciennes données restent à l'écran : le dire, sans les effacer. */
export function StaleNotice({ error, onRetry, retrying }: { error: unknown; onRetry: () => void; retrying?: boolean }) {
  const tr = useT()
  return (
    <Notice
      tone="warn"
      title={tr('ui.states.error.stale')}
      action={
        <Button size="sm" variant="outline" onClick={onRetry} loading={retrying}>
          {tr('ui.states.error.retry')}
        </Button>
      }
    >
      {errorText(error)}
    </Notice>
  )
}

/** La recherche n'a rien trouvé : à ne pas confondre avec « il n'y a rien » (liste vide). */
export function NoResults({ query, onClear, partial }: { query: string; onClear: () => void; partial?: boolean }) {
  const tr = useT()
  return (
    <EmptyState
      icon={<SearchX size={19} />}
      title={tr('ui.states.search.none_title', { query })}
      action={
        <Button size="sm" variant="outline" onClick={onClear}>
          {tr('ui.states.search.clear')}
        </Button>
      }
    >
      {partial ? tr('ui.states.search.none_on_page') : tr('ui.states.search.none_text')}
    </EmptyState>
  )
}

/** Réponse à une décision : ce qui vient d'être fait, et sur quoi. */
export function Outcome({ title, children, onClose }: { title: ReactNode; children?: ReactNode; onClose: () => void }) {
  const tr = useT()
  return (
    <div role="status" className="pop flex items-start gap-3 rounded-xl border border-ok/25 bg-ok/[0.06] px-4 py-3">
      <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-ok" aria-hidden />
      <div className="min-w-0 flex-1 text-[13.5px] leading-relaxed">
        <p className="font-medium text-ink">{title}</p>
        {children && <div className="mt-0.5 text-mute">{children}</div>}
      </div>
      <button type="button" onClick={onClose} aria-label={tr('ui.states.outcome.dismiss')} className="rounded-md p-1 text-faint hover:bg-sunken hover:text-ink">
        <X size={14} />
      </button>
    </div>
  )
}

/**
 * Affiche une lecture dans son état du moment : squelette au premier chargement, erreur avec réessai, puis le contenu
 * (estompé pendant un rechargement, et signalé comme périmé si ce rechargement échoue).
 */
export function AsyncBlock<T>({ query, skeleton, children }: { query: QueryState<T>; skeleton?: ReactNode; children: (data: T) => ReactNode }) {
  const { data, error, loading, reload } = query
  if (data === undefined) {
    if (error) return <ErrorState error={error} onRetry={reload} retrying={loading} />
    return <>{skeleton ?? <SkeletonLines />}</>
  }
  return (
    <div className="space-y-3">
      {error !== undefined && <StaleNotice error={error} onRetry={reload} retrying={loading} />}
      <div aria-busy={loading} className={cn('transition-opacity duration-200', loading && 'opacity-50')}>
        {children(data)}
      </div>
    </div>
  )
}
