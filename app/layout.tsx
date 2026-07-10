import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'VolleyShuffle — Embaralhe seus Times',
  description:
    'Embaralhe times de vôlei de quadra e areia de forma justa e automática. Quarteto e sexteto com equilíbrio de posições e bloqueadores.',
  manifest: '/manifest.json',
  applicationName: 'VolleyShuffle',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'VolleyShuffle',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'VolleyShuffle',
    description: 'Embaralhe times de vôlei de forma justa e automática',
    type: 'website',
    locale: 'pt_BR',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#070f1c' },
    { media: '(prefers-color-scheme: light)', color: '#070f1c' },
  ],
  viewportFit: 'cover',
  colorScheme: 'dark',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="VolleyShuffle" />
        <meta name="msapplication-TileColor" content="#070f1c" />
        <meta name="msapplication-TileImage" content="/icon-192.png" />
      </head>
      <body className="antialiased font-body">
        <div className="app-bg" aria-hidden="true" />
        <div className="noise-overlay" aria-hidden="true" />
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  )
}
