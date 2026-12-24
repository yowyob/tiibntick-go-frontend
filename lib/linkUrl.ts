/**
 * Adresse de Link (la carte du réseau) : `NEXT_PUBLIC_LINK_URL` quand elle est donnée, sinon le Link local en
 * développement et celui de l'environnement de test en ligne.
 */
export function linkBaseUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_LINK_URL?.trim().replace(/\/+$/, '')
  if (fromEnv) return fromEnv
  return process.env.NODE_ENV === 'production' ? 'https://tiilink-dev.yowyob.com' : 'http://localhost:3060'
}

/** Lien qui ouvre Link directement sur un colis. */
export function trackOnMapUrl(code: string): string {
  return `${linkBaseUrl()}/?track=${encodeURIComponent(code)}`
}

/** Page « Covoiturage de colis » de Link (suggestions de transfert par point relais, acceptation, suivi). */
export function poolingUrl(): string {
  return `${linkBaseUrl()}/pooling`
}
