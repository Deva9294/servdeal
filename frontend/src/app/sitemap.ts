import { MetadataRoute } from 'next';
import { SERVICES } from '@/data/services';
import { API_URL, SITE_URL } from '@/lib/constants';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = SITE_URL.replace(/\/$/, '');
  const staticPages = [
    '', 'about', 'services', 'how-it-works', 'become-provider', 'contact',
    'faqs', 'blog', 'careers', 'terms', 'privacy', 'refund', 'safety', 'help', 'support',
  ];

  // Prefer the live active catalogue. Keep a fallback only when the catalogue endpoint fails.
  let candidates: Array<{ slug?: string }> = SERVICES;
  try {
    const response = await fetch(`${API_URL.replace(/\/$/, '')}/services`, { next: { revalidate: 3600 } });
    if (response.ok) {
      const payload = await response.json();
      if (Array.isArray(payload.data)) candidates = payload.data;
    }
  } catch {
    // The detail check below prevents stale fallback entries from reaching the sitemap.
  }

  const candidateSlugs = [...new Set(candidates.map((service) => service.slug).filter((slug): slug is string => Boolean(slug)))];
  const validSlugs: string[] = [];
  // Validate in small batches. A service is listed only when its public detail API returns it.
  for (let index = 0; index < candidateSlugs.length; index += 8) {
    const batch = candidateSlugs.slice(index, index + 8);
    const results = await Promise.all(batch.map(async (slug) => {
      try {
        const response = await fetch(`${API_URL.replace(/\/$/, '')}/services/${encodeURIComponent(slug)}`, { next: { revalidate: 3600 } });
        if (!response.ok) return null;
        const payload = await response.json();
        return payload.data?.slug === slug ? slug : null;
      } catch {
        return null;
      }
    }));
    validSlugs.push(...results.filter((slug): slug is string => Boolean(slug)));
  }

  const citySlugs = ['rehti', 'sehore', 'bhopal', 'indore', 'itarsi', 'hoshangabad', 'dewas', 'ujjain', 'jabalpur', 'gwalior', 'mandsaur', 'sagar', 'delhi', 'mumbai', 'pune', 'jaipur', 'lucknow', 'kanpur', 'agra', 'ahmedabad', 'surat', 'nagpur', 'hyderabad', 'bengaluru', 'chennai', 'kolkata'];
  const lastModified = new Date();
  return [
    ...staticPages.map((path) => ({
      url: path ? `${base}/${path}` : base,
      lastModified,
      changeFrequency: 'weekly' as const,
      priority: path === '' ? 1 : 0.7,
    })),
    ...citySlugs.map((city) => ({
      url: `${base}/services-in/${city}`,
      lastModified,
      changeFrequency: 'weekly' as const,
      priority: 0.65,
    })),
    ...validSlugs.map((slug) => ({
      url: `${base}/services/${slug}`,
      lastModified,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ];
}
