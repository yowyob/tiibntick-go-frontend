import fr from '@/locales/fr.json'
import { setGlobalTranslator } from '@/lib/i18n/global'
import { createTranslator, type Bundle } from '@/lib/i18n/messages'

// Services and helpers translate through the global translator; in tests it speaks French, like the default UI.
setGlobalTranslator(createTranslator('fr', fr as Bundle, null))
