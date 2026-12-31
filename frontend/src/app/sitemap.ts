import { MetadataRoute } from 'next';
import { SERVICES } from '@/data/services';
import { SITE_URL } from '@/lib/constants';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_URL.replace(/\/$/, '');
  const staticPages = [
    '', 'about', 'services', 'how-it-works', 'become-provider', 'contact',
    'faqs', 'blog', 'careers', 'terms', 'privacy', 'refund', 'safety', 'help', 'support',
  ];

  // Keep sitemap generation independent of the backend. Google must be able to
  // fetch this route even when the catalogue API is slow or temporarily offline.
  const citySlugs = [
    'rehti', 'sehore', 'bhopal', 'indore', 'itarsi', 'hoshangabad', 'dewas',
    'ujjain', 'jabalpur', 'gwalior', 'mandsaur', 'sagar', 'delhi', 'mumbai',
    'pune', 'jaipur', 'lucknow', 'kanpur', 'agra', 'ahmedabad', 'surat',
    'nagpur', 'hyderabad', 'bengaluru', 'chennai', 'kolkata',
  ];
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
      priority: city === 'sehore' ? 0.8 : 0.65,
    })),
    ...SERVICES.map((service) => ({
      url: `${base}/services/${service.slug}`,
      lastModified,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ];
}
