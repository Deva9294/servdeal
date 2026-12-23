import type { Metadata } from 'next';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { HeroSection } from '@/components/home/HeroSection';
import { PopularServices } from '@/components/home/PopularServices';
import { HowItWorks } from '@/components/home/HowItWorks';
import { ProviderCTA } from '@/components/home/ProviderCTA';
import { PWAInstallPrompt } from '@/components/home/PWAInstallPrompt';
import { HomeTrustSection } from '@/components/home/HomeTrustSection';
import { BRAND, SITE_URL } from '@/lib/constants';

export const metadata: Metadata = {
  title: `${BRAND.name} | ${BRAND.tagline}`,
  description: 'Discover active local services, compare available professionals and manage your service bookings with ServDeal.',
  keywords: ['home services', 'local professionals', 'service booking', 'ServDeal'],
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: BRAND.name,
  description: 'Discover local services and manage service bookings.',
  url: SITE_URL,
};

export default function HomePage() {
  return (
    <PublicLayout>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <HeroSection />
      <PopularServices />
      <HowItWorks />
      <HomeTrustSection />
      <ProviderCTA />
      <PWAInstallPrompt />
    </PublicLayout>
  );
}
