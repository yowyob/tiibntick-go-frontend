/**
 * Pont entre la logique (qui a besoin du code) et la fenêtre qui le demande (ProofVaultDialog, montée une fois dans
 * l'application). Une seule demande à la fois : une deuxième attend la réponse de la première.
 */
export type VaultPromptMode = 'setup' | 'unlock'
export type VaultPrompter = (mode: VaultPromptMode) => Promise<boolean>

let prompter: VaultPrompter | null = null
let current: Promise<boolean> | null = null

export function registerVaultPrompter(fn: VaultPrompter | null) {
  prompter = fn
}

/** Vrai si le coffre est prêt à l'issue de la fenêtre ; faux si la personne renonce (ou si aucune fenêtre n'est montée). */
export function askForVaultCode(mode: VaultPromptMode): Promise<boolean> {
  if (!prompter) return Promise.resolve(false)
  current ??= prompter(mode).finally(() => { current = null })
  return current
}
