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
  title: BRAND.tagline,
  description: 'Find available, verified workers for home, farm, construction, cleaning and daily work in Rehti, Sehore and nearby areas with ServDeal.',
  keywords: ['ServDeal', 'find workers near me', 'hire daily workers', 'farm workers', 'construction workers', 'home helpers', 'skilled workers in Sehore', 'workers in Rehti'],
  alternates: { canonical: '/' },
  openGraph: { title: `${BRAND.name} | ${BRAND.tagline}`, description: 'Find and hire available workers for everyday work with ServDeal.', url: SITE_URL, siteName: BRAND.name, locale: 'en_IN', type: 'website' },
};

export default function HomePage() {
  return (
    <PublicLayout>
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
