import { MetadataRoute } from 'next';
import { SERVICES } from '@/data/services';
import { SITE_URL } from '@/lib/constants';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_URL.replace(/\/$/, '');
  const staticPages = [
    '', 'about', 'services', 'how-it-works', 'become-provider', 'contact',
    'faqs', 'blog', 'careers', 'terms', 'privacy', 'refund', 'safety', 'help', 'support',
  ];

  return [
    ...staticPages.map((path) => ({
      url: path ? `${base}/${path}` : base,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: path === '' ? 1 : 0.8,
    })),
    ...SERVICES.map((s) => ({
      url: `${base}/services/${s.slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.9,
    })),
  ];
}
