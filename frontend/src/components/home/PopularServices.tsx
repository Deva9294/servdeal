'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { ServiceShelf } from '@/components/ui-v2/ServiceShelf';
import { toMarketplaceServices } from '@/lib/marketplace/adapters';

export function PopularServices() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['active-service-catalogue'],
    queryFn: async () => {
      const response = await api.get('/services');
      return response.data?.data || [];
    },
    staleTime: 60_000,
  });
  const services = toMarketplaceServices(data);
  const categories = useMemo(() => {
    const seen = new Set<string>();
    return services.filter((service) => {
      const key = service.categorySlug || service.category || service.slug;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 6);
  }, [services]);
  const featured = useMemo(() => {
    const selected = new Set<string>();
    const picks = services.filter((service) => {
      const key = service.categorySlug || service.category || service.slug;
      if (selected.has(key)) return false;
      selected.add(key);
      return true;
    }).slice(0, 8);
    if (picks.length < 8) {
      for (const service of services) {
        if (picks.length >= 8) break;
        if (!picks.some((item) => item.id === service.id)) picks.push(service);
      }
    }
    return picks;
  }, [services]);

  return (
    <section className="bg-[#f7f8fb] py-8 sm:py-11">
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-orange-700">ServDeal marketplace</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0b1f4d] sm:text-3xl">Services for everyday needs</h2>
            <p className="mt-1 max-w-xl text-sm text-slate-600">Choose a category and find the right local professional.</p>
          </div>
          <Link href="/services" className="inline-flex w-fit items-center rounded-full bg-[#0b1f4d] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-orange-600">View all services <span className="ml-2">→</span></Link>
        </div>
        {!isLoading && !isError && categories.length > 0 && (
          <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
            {categories.map((category) => (
              <Link key={category.categorySlug || category.slug} href={category.categorySlug ? `/services?category=${category.categorySlug}` : '/services'} className="shrink-0 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-orange-300 hover:text-orange-700">
                {category.category || category.name}
              </Link>
            ))}
          </div>
        )}
      </div>
      {isError ? (
        <div className="mx-auto max-w-7xl px-4 py-8 lg:px-6"><div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Services could not be loaded right now. Please try again shortly.</div></div>
      ) : (
        <ServiceShelf title="Popular services" subtitle="A quick look at services available on ServDeal." services={featured} loading={isLoading} emptyText="There are no active services to show right now." compact showAdminPrice />
      )}
    </section>
  );
}
