import type { Metadata } from 'next'
import { LegalShell } from '@/components/legal-shell'
import { getServerTranslator } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerTranslator()
  return { title: t('legal.layout.meta_title'), description: t('legal.layout.meta_description') }
}

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return <LegalShell>{children}</LegalShell>
}
