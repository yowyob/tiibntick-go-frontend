/**
 * Mapping produit FE ↔ gofp Core (ADR-021).
 * GO ↔ FIXED_PRICE, FREELANCER ↔ QUOTE_REQUEST.
 * Ne jamais envoyer FIXED/QUOTE bruts au Core.
 */

export type UiPlatform = 'GO' | 'FREELANCER'
export type UiPricingMode = 'FIXED' | 'QUOTE'
export type CorePricingMode = 'FIXED_PRICE' | 'QUOTE_REQUEST'

/** FE platform / pricingMode UI → valeur Core. */
export function toCorePricingMode(
  platformOrMode?: string | null,
): CorePricingMode {
  const v = String(platformOrMode || '').toUpperCase()
  if (
    v === 'QUOTE' ||
    v === 'QUOTE_REQUEST' ||
    v === 'FREELANCER'
  ) {
    return 'QUOTE_REQUEST'
  }
  return 'FIXED_PRICE'
}

/** Core pricingMode → UI pricingMode. */
export function toUiPricingMode(core?: string | null): UiPricingMode {
  const v = String(core || '').toUpperCase()
  if (v === 'QUOTE_REQUEST' || v === 'QUOTE' || v === 'FREELANCER') return 'QUOTE'
  return 'FIXED'
}

/** Core pricingMode (ou platform explicite) → UI platform. */
export function toUiPlatform(
  corePricingMode?: string | null,
  explicitPlatform?: string | null,
): UiPlatform {
  if (explicitPlatform) {
    const p = String(explicitPlatform).toUpperCase()
    if (p === 'FREELANCER' || p === 'GO') return p as UiPlatform
  }
  return toUiPricingMode(corePricingMode) === 'QUOTE' ? 'FREELANCER' : 'GO'
}

/** Prépare le payload création annonce pour Core. */
export function toCoreAnnouncementPayload<T extends Record<string, unknown>>(payload: T): T & {
  pricingMode: CorePricingMode
} {
  const platform = payload.platform as string | undefined
  const pricingMode = payload.pricingMode as string | undefined
  const coreMode = toCorePricingMode(pricingMode || platform)
  const { autoPublish: _a, platform: _p, ...rest } = payload as T & {
    autoPublish?: boolean
    platform?: string
  }
  return {
    ...(rest as T),
    pricingMode: coreMode,
  }
}
