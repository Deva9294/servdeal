import { MetadataRoute } from 'next';
import { SERVICES } from '@/data/services';
import { SITE_URL } from '@/lib/constants';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_URL.replace(/\\/$/, '');
  const staticPages = [
    '', 'about', 'services', 'how-it-works', 'become-provider', 'contact',
    'faqs', 'blog', 'careers', 'terms', 'privacy', 'refund', 'safety', 'help', 'support',
  ];

  // Keep sitemap generation independent of the backend. Google must be able to
  // fetch this route even when the catalogue API is slow or temporarily offline.
  // Only publish city landing pages where ServDeal currently has a verified launch footprint.
  // Expand this list only after operations confirm active provider coverage in a new city.
  const citySlugs = ['rehti', 'sehore'];

  // These catalogue slugs currently resolve to Service Not Found on the live site.
  // Keep them out of the XML sitemap until the corresponding services are active.
  const unavailableServiceSlugs = new Set([
    'chimney-service',
    'dishwasher-repair',
    'geyser-repair',
    'microwave-repair',
    'refrigerator-repair',
    'tablet-repair',
    'tv-repair',
    'game-console-repair',
  ]);

  return [
    ...staticPages.map((path) => ({
      url: path ? `${base}/${path}` : base,
      changeFrequency: 'weekly' as const,
      priority: path === '' ? 1 : 0.7,
    })),
    ...citySlugs.map((city) => ({
      url: `${base}/services-in/${city}`,
      changeFrequency: 'weekly' as const,
      priority: city === 'sehore' ? 0.8 : 0.65,
    })),
    ...SERVICES.filter((service) => !unavailableServiceSlugs.has(service.slug)).map((service) => ({
      url: `${base}/services/${service.slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ];
}
