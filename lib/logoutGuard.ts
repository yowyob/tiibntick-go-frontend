/** Avant de se déconnecter, la fenêtre des preuves non envoyées (si montée) peut demander confirmation (D-256). */
type Guard = () => Promise<boolean>
let guard: Guard | null = null

export function registerLogoutGuard(g: Guard | null) {
  guard = g
}

/** Vrai si la déconnexion peut avoir lieu. */
export function canLogout(): Promise<boolean> {
  return guard ? guard() : Promise.resolve(true)
}
