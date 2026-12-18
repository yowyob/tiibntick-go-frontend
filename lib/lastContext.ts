/**
 * Remembers, per account e-mail and in this browser only, the sign-in space (context) where the person's profile
 * was last found. A person with several spaces ("Mon espace", "Espace partagé"…) is then taken back to the one
 * holding their profile, instead of being asked to create it again in an empty one.
 */
const PREFIX = 'tnt_profile_context:'

export type RememberedContext = { contextId: string; kind?: string; tenantId?: string | null }

const keyOf = (email: string) => `${PREFIX}${email.trim().toLowerCase()}`

export function rememberProfileContext(email: string, ctx: RememberedContext): void {
  if (!email.trim() || !ctx.contextId) return
  try {
    localStorage.setItem(keyOf(email), JSON.stringify(ctx))
  } catch {
    /* storage blocked: the person just picks the space themselves */
  }
}

export function recallProfileContext(email: string): RememberedContext | null {
  if (!email.trim()) return null
  try {
    const raw = localStorage.getItem(keyOf(email))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return typeof parsed?.contextId === 'string' ? (parsed as RememberedContext) : null
  } catch {
    return null
  }
}

/** The space to preselect among the ones offered: the remembered one, else the shared space, else the first. */
export function pickContext<T extends { contextId: string; kind?: string; tenantId?: string | null }>(
  contexts: T[],
  remembered: RememberedContext | null,
): T | undefined {
  if (remembered) {
    const exact = contexts.find((c) => c.contextId === remembered.contextId)
    if (exact) return exact
    const sameTenant = remembered.tenantId ? contexts.find((c) => c.tenantId === remembered.tenantId) : undefined
    if (sameTenant) return sameTenant
  }
  return contexts.find((c) => c.kind === 'SHARED_SPACE') ?? contexts[0]
}
