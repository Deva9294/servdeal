import type { Metadata } from 'next';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { HeroSection } from '@/components/home/HeroSection';
import { PopularServices } from '@/components/home/PopularServices';
import { WorkerServices } from '@/components/home/WorkerServices';
import { HowItWorks } from '@/components/home/HowItWorks';
import { ProviderCTA } from '@/components/home/ProviderCTA';
import { PWAInstallPrompt } from '@/components/home/PWAInstallPrompt';
import { HomeTrustSection } from '@/components/home/HomeTrustSection';
import { HomePlatformSection } from '@/components/home/HomePlatformSection';
import { BRAND, SITE_URL } from '@/lib/constants';

export const metadata: Metadata = {
  title: `${BRAND.name} | ${BRAND.tagline}`,
  description: 'Find local home, repair and cleaning services in Rehti and Sehore. Check provider availability and book with ServDeal.',
  keywords: ['ServDeal', 'home services in Sehore', 'service booking in Rehti', 'local service professionals', 'AC repair', 'electrician', 'plumber', 'home cleaning'],
  alternates: { canonical: '/' },
  openGraph: { title: `${BRAND.name} | ${BRAND.tagline}`, description: 'Find and book local services with ServDeal in Rehti, Sehore and nearby areas.', url: SITE_URL, siteName: BRAND.name, locale: 'en_IN', type: 'website' },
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
      <WorkerServices />
      <HowItWorks />
      <HomePlatformSection />
      <HomeTrustSection />
      <ProviderCTA />
      <PWAInstallPrompt />
    </PublicLayout>
  );
}
