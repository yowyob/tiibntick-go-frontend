import type { Metadata } from 'next'
import { getServerTranslator } from '@/lib/i18n/server'
import CguContent from './content'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerTranslator()
  return {
    title: t('legal.cgu.meta_title'),
    description: t('legal.cgu.meta_description'),
  }
}

export default function CguPage() {
  return <CguContent />
}
