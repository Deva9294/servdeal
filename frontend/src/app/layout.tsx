import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AppProviders } from '@/providers/AppProviders';
import { BRAND, SITE_URL } from '@/lib/constants';
import GlobalLoader from '@/components/layout/GlobalLoader';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${BRAND.name} | ${BRAND.tagline}`,
    template: `%s | ${BRAND.name}`,
  },
  description: 'Discover active local services, compare available professionals and manage bookings with ServDeal.',
  keywords: ['home services', 'local professionals', 'service booking', 'ServDeal'],
  icons: {
    icon: [{ url: '/servdeal-logo.png?v=20270101-3', type: 'image/png', sizes: 'any' }],
    shortcut: [{ url: '/servdeal-logo.png?v=20270101-3', type: 'image/png' }],
    apple: [{ url: '/servdeal-logo.png?v=20270101-3', type: 'image/png' }],
  },
  verification: {
    google: 'pk5_eaVyybHjzd-Z80vsqn1W_KQkGD0h5igmLeioSV0',
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    siteName: BRAND.name,
    title: BRAND.name,
    description: BRAND.tagline,
    url: SITE_URL,
  },
  twitter: { card: 'summary_large_image', title: BRAND.name, description: BRAND.tagline },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/servdeal-logo.png?v=20270101-3" type="image/png" />
        <link rel="shortcut icon" href="/servdeal-logo.png?v=20270101-3" type="image/png" />
        <link rel="apple-touch-icon" href="/servdeal-logo.png?v=20270101-3" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#ff7a00" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="ServDeal" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', () => {
                  navigator.serviceWorker.register('/sw.js').catch(console.error);
                });
              }
            `,
          }}
        />
      </head>
      <body className={`${inter.variable} antialiased`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([
              {
                '@context': 'https://schema.org',
                '@type': 'Organization',
                name: BRAND.name,
                url: SITE_URL,
                slogan: BRAND.tagline,
                email: BRAND.email,
                telephone: BRAND.phone,
                description: 'A digital platform to discover local service professionals and manage service bookings.',
              },
              {
                '@context': 'https://schema.org',
                '@type': 'WebSite',
                name: BRAND.name,
                url: SITE_URL,
                inLanguage: 'en-IN',
              },
            ]),
          }}
        />
        <AppProviders>
          <GlobalLoader />
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
