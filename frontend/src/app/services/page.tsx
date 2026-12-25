import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PageHero } from '@/components/content/PageHero';
import { API_URL } from '@/lib/constants';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import { Badge } from '@/components/ui/Badge';
import { BRAND, SITE_URL } from '@/lib/constants';


export const revalidate = 60;

async function getCatalogue() {
  try {
    const [servicesResponse, categoriesResponse] = await Promise.all([
      fetch(`${API_URL.replace(/\/$/, '')}/services`, { next: { revalidate: 60 } }),
      fetch(`${API_URL.replace(/\/$/, '')}/services/categories`, { next: { revalidate: 60 } }),
    ]);
    const servicesPayload = servicesResponse.ok ? await servicesResponse.json() : { data: [] };
    const categoriesPayload = categoriesResponse.ok ? await categoriesResponse.json() : { data: [] };
    return { services: servicesPayload.data || [], categories: categoriesPayload.data || [] };
  } catch {
    return { services: [], categories: [] };
  }
}

export const metadata: Metadata = {
  title: `All Services | ${BRAND.name}`,
  description: `Browse all active home services in ${BRAND.defaultCity}. Find and book trusted professionals online.`,
  keywords: ['home services', 'AC repair', 'electrician', 'plumber', 'cleaning', 'construction', 'ServDeal', 'Rehti', 'Sehore'],
  alternates: { canonical: '/services' },
  openGraph: {
    title: `All Services | ${BRAND.name}`,
    description: `Browse active services in ${BRAND.defaultCity}. Instant booking and transparent pricing.`,
    url: '/services',
  },
};

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ q?: string; search?: string; category?: string }> }) {
  const params = await searchParams;
  const { services: catalogue, categories } = await getCatalogue();
  const query = (params.q || params.search || '').trim().toLowerCase();
  const services = catalogue.filter((service: { name: string; description?: string; shortDescription?: string; category?: { slug?: string } }) => {
    const matchesQuery = !query || [service.name, service.description || '', service.shortDescription || ''].some((value) => value.toLowerCase().includes(query));
    const matchesCategory = !params.category || service.category?.slug === params.category;
    return matchesQuery && matchesCategory;
  });
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'ServDeal Services',
    itemListElement: services.map((service: { name: string; slug: string }, index: number) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: service.name,
      url: `${SITE_URL.replace(/\\/$/, '')}/services/${service.slug}`,
    })),
  };

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PageHero
        title="All"
        highlight="Services"
        description={`${services.length} active services with upfront pricing and availability across ${BRAND.defaultCity}.`}
      />

      {/* Category Browse */}
      <section className="pb-8 pt-12">
        <div className="mx-auto max-w-7xl px-4 lg:px-6">
          <h2 className="text-2xl font-bold text-brand-navy">Browse by Category</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {categories.map((cat: { _id: string; slug: string; name: string; icon?: string }) => (
              <Link
                key={cat._id || cat.slug}
                href={`/services?category=${cat.slug}`}
                className="flex items-center gap-3 rounded-xl bg-white p-3 border border-slate-100 card-shadow transition hover:-translate-y-0.5 hover:border-brand-orange/30"
              >
                <ServiceIcon name={cat.icon || "Wrench"} className="bg-brand-orange/10 text-brand-orange shrink-0" iconClassName="h-5 w-5" />
                <span className="text-sm font-semibold text-brand-navy">{cat.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* All Services */}
      <section className="pb-20 pt-8">
        <div className="mx-auto max-w-7xl px-4 lg:px-6">
          <h2 className="text-2xl font-bold text-brand-navy">{query ? `Results for “${params.q || params.search}”` : 'All Services'}</h2>
          {!services.length && <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No active services match this search. Try another service name or browse all categories.</p>}
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {services.map((service: { slug: string; icon?: string; color?: string; name: string; description?: string; shortDescription?: string; basePrice?: number }) => (
              <Link
                key={service.slug}
                href={`/services/${service.slug}`}
                className="group rounded-2xl bg-white p-5 card-shadow border border-slate-100 transition hover:-translate-y-1 hover:border-brand-orange/30"
              >
                <ServiceIcon name={service.icon || "Wrench"} className={service.color || "bg-orange-100 text-brand-orange"} />
                <h2 className="mt-4 font-semibold text-brand-navy group-hover:text-brand-orange">
                  {service.name}
                </h2>
                <p className="mt-1 text-sm text-slate-600 line-clamp-2">{service.shortDescription || service.description || ''}</p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-sm font-semibold text-brand-orange">
                    From ₹{service.basePrice || 0}
                  </span>
                  <Badge status="active" className="text-[10px]">
                    Popular
                  </Badge>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
