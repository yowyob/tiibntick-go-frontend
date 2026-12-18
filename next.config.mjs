/** @type {import('next').NextConfig} */

// La plateforme d'administration TiiBnTick vit dans Entry : ce dépôt n'a plus de console /admin.
// Un compte administrateur qui arrive ici (connexion, ancien signet) est envoyé là-bas.
const ADMIN_CONSOLE_URL = process.env.ADMIN_CONSOLE_URL || 'https://tiibntick.yowyob.com/admin'

const nextConfig = {
  // Le typage est propre (tsc sans erreur) : une erreur de type doit casser le build, pas partir en production.
  images: {
    unoptimized: true,
  },
  experimental: {
    // Le cache disque de Turbopack grossit sans limite en développement (plus de 2 Go constatés) et sature les cœurs au
    // démarrage pour le recompacter. Sans lui, le démarrage à froid reste de l'ordre de la seconde.
    turbopackFileSystemCacheForDev: false,
    // Imports « barrel » réduits aux seules icônes / fonctions réellement utilisées.
    optimizePackageImports: ['lucide-react'],
  },
  // Anciennes adresses (françaises ou d'avant la refonte) : redirigées de façon permanente vers leur nouvelle adresse
  // en anglais, query string conservée. Des signets, des e-mails (réinitialisation de mot de passe) et des notifications
  // du Core pointent encore vers elles.
  async redirects() {
    const moved = [
      ['/connexion', '/login'],
      ['/inscription', '/register'],
      ['/mot-de-passe-oublie', '/forgot-password'],
      ['/reinitialiser-mot-de-passe', '/reset-password'],
      ['/abonnements', '/subscriptions'],
      ['/mediateur', '/mediator'],
      ['/livraison/:id/suivi', '/delivery/:id/tracking'],
      ['/livraison/:id/notation', '/delivery/:id/rating'],
      ['/legal/cgu', '/legal/terms'],
      ['/legal/mentions-legales', '/legal/notice'],
      // Les trois anciens assistants d'envoi sont remplacés par un seul parcours : /send-parcel?mode=go|freelancer.
      ['/expedition', '/send-parcel'],
      ['/expedition/go', '/send-parcel?mode=go'],
      ['/expedition/user', '/send-parcel?mode=freelancer'],
      ['/pre-expedition', '/send-parcel'],
    ].map(([source, destination]) => ({ source, destination, permanent: true }))
    return [
      ...moved,
      // Pas de console d'administration dans Go : /admin est redirigé vers la plateforme d'administration d'Entry.
      { source: '/admin/:path*', destination: ADMIN_CONSOLE_URL, permanent: false },
    ]
  },
  allowedDevOrigins: ['[::1]'],
}

export default nextConfig
