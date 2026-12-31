import { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/constants';

export default function robots(): MetadataRoute.Robots {
  const base = SITE_URL.replace(/\/$/, '');
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/services/', '/services-in/', '/about', '/how-it-works', '/become-provider', '/contact', '/faqs', '/blog', '/careers'],
      disallow: [
        '/admin/', '/dashboard/', '/provider/', '/worker/', '/employee/',
        '/employer/dashboard/', '/login', '/register', '/otp', '/verify-email',
        '/forgot-password', '/reset-password', '/api/',
      ],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
