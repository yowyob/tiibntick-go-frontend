import { ServiceWorkerRegistration } from "@/components/shell/ServiceWorkerRegistration"
import type { Metadata } from 'next'
import { Instrument_Sans, Instrument_Serif, JetBrains_Mono } from 'next/font/google'
import './globals.css'

// Polices de la console TiiBnTick (reprises d'Entry), auto-hébergées au build : aucun appel à Google à l'exécution.
const sans = Instrument_Sans({ subsets: ['latin'], variable: '--font-sans-ui', display: 'swap' })
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-serif-ui', display: 'swap' })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono-ui', display: 'swap' })
import { MotionProvider } from '@/components/motion/primitives'
import { ThemeProvider } from '@/components/theme-provider'
import ProofVaultDialogs from '@/components/freelancer/ProofVaultDialogs'
import { AuthProvider } from '@/context/AuthContext'
import { AccountProvider } from '@/context/AccountContext'
import { NotificationProvider } from '@/context/NotificationContext'
import { cookies } from 'next/headers'
import { Toaster } from '@/components/ui/toaster'
import { SlowLoader } from '@/components/ui/slow-loader'
import LocationTracker from '@/components/LocationTracker'
import { I18nProvider } from '@/context/I18nContext'
import { ProfilePhotoProvider } from '@/context/ProfilePhotoContext'
import LanguagePrompt from '@/components/LanguagePrompt'
import { getRequestLanguage, getServerTranslator, hasChosenLanguage } from '@/lib/i18n/server'
import { loadEmbedded } from '@/lib/i18n/embedded'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerTranslator()
  return {
  title: 'TiiBnTick Go',
  description: t('app.metadata_description'),
  icons: {
    icon: [
      { url: '/brand/favicon.ico', sizes: 'any' },
      { url: '/brand/icon-32.png', type: 'image/png', sizes: '32x32' },
      { url: '/brand/icon-192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: '/brand/icon-180.png',
  },
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // Read theme cookie on the server to keep SSR class consistent
  // Support both API shapes: cookies may be a function (cookies()) or an object (cookies)
  const cookieStore: any = typeof cookies === 'function' ? await cookies() : cookies;
  let themeCookie = 'light';
  try {
    const getter = cookieStore?.get; // could be function
    const raw = typeof getter === 'function' ? getter.call(cookieStore, 'theme') : cookieStore?.get?.('theme');
    if (raw) {
      // raw can be string or { value }
      themeCookie = typeof raw === 'string' ? raw : (raw?.value ?? 'light');
    }
  } catch (e) {
    // fallback
    themeCookie = 'light';
  }

  // Language of this request (saved choice → browser → French): the first paint is already in it.
  const language = await getRequestLanguage()
  const languageChosen = await hasChosenLanguage()
  const bundle = await loadEmbedded(language)

  return (
    <html lang={language} suppressHydrationWarning className={`${sans.variable} ${serif.variable} ${mono.variable} ${themeCookie === 'dark' ? 'dark' : 'light'}`} style={{ colorScheme: themeCookie as any }}>
      <body className="font-sans antialiased">
        <ThemeProvider attribute="class">
          <MotionProvider>
          <AuthProvider>
            <I18nProvider initialLanguage={language} initialBundle={bundle}>
              <AccountProvider>
              <ProfilePhotoProvider>
                <NotificationProvider>
                  <LocationTracker />
                  <ProofVaultDialogs />
                  <LanguagePrompt firstVisit={!languageChosen} />
                  {children}
                  <Toaster />
                  <ServiceWorkerRegistration />
                  <SlowLoader />
                </NotificationProvider>
              </ProfilePhotoProvider>
              </AccountProvider>
            </I18nProvider>
          </AuthProvider>
          </MotionProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
