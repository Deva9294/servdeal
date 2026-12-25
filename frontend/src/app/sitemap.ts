import { MetadataRoute } from 'next';
import { SERVICES } from '@/data/services';
import { API_URL, SITE_URL } from '@/lib/constants';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = SITE_URL.replace(/\\/$/, '');
  const staticPages = [
    '', 'about', 'services', 'how-it-works', 'become-provider', 'contact',
    'faqs', 'blog', 'careers', 'terms', 'privacy', 'refund', 'safety', 'help', 'support',
  ];

  // Prefer the live active catalogue so removed/inactive services are not advertised to crawlers.
  let liveServices: Array<{ slug?: string }> = [];
  try {
    const response = await fetch(`${API_URL.replace(/\\/$/, '')}/services`, { next: { revalidate: 3600 } });
    if (response.ok) {
      const payload = await response.json();
      if (Array.isArray(payload.data)) liveServices = payload.data;
    }
  } catch {
    // Keep the known catalogue as a fallback if the API is temporarily unavailable.
  }

  const slugs = [...new Set((liveServices.length ? liveServices : SERVICES).map((service) => service.slug).filter((slug): slug is string => Boolean(slug)))];
  const lastModified = new Date();
  return [
    ...staticPages.map((path) => ({
      url: path ? `${base}/${path}` : base,
      lastModified,
      changeFrequency: 'weekly' as const,
      priority: path === '' ? 1 : 0.7,
    })),
    ...slugs.map((slug) => ({
      url: `${base}/services/${slug}`,
      lastModified,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ];
}
