/**
 * Copie un texte dans le presse-papiers. L'API moderne n'existe qu'en contexte sécurisé (https, localhost) : sur un
 * poste en http, ou dans un navigateur ancien, on retombe sur une copie par sélection. Renvoie `false` si rien n'a marché
 * (l'appelant doit alors le dire, pas faire semblant).
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // refus de permission, document sans focus… : on tente la copie par sélection
  }
  return legacyCopy(text)
}

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') return false
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.opacity = '0'
  document.body.appendChild(area)
  try {
    area.select()
    area.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(area)
  }
}
