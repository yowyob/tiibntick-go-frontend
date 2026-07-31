import type { Metadata } from 'next'
import { LegalShell } from '@/components/legal-shell'

export const metadata: Metadata = {
  title: 'Légal - TiiBnTick',
  description: 'Mentions légales, Conditions d\'Utilisation, Politique de confidentialité et Politique de Cookies TiiBnTick',
}

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return <LegalShell>{children}</LegalShell>
}
