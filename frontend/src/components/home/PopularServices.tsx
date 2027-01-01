'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { ServiceShelf } from '@/components/ui-v2/ServiceShelf';
import { toMarketplaceServices } from '@/lib/marketplace/adapters';

export function PopularServices() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['active-service-catalogue'],
    queryFn: async () => {
      const response = await api.get('/services');
      return (response.data?.data || []) as CatalogueService[];
    },
    staleTime: 60_000,
  });

  const services = toMarketplaceServices(data).slice(0, 12);

  return (
    <div className="sd-page">
      <div className="mx-auto max-w-7xl px-4 pt-8 lg:px-6">
        <div className="sd-espresso overflow-hidden rounded-[26px] p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-orange-200">ServDeal • Home services</p>
          <div className="mt-2 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="max-w-xl text-2xl font-bold leading-tight sm:text-3xl">Everyday help, right where you need it.</h2>
              <p className="mt-2 max-w-lg text-sm leading-6 text-white/70">Explore active services and choose a professional who matches the work you need.</p>
            </div>
            <Link href="/services" className="inline-flex w-fit items-center rounded-full bg-white px-5 py-3 text-sm font-bold text-stone-900 transition hover:bg-orange-50">Explore services <span className="ml-2">→</span></Link>
          </div>
        </div>
      </div>
      {isError ? (
        <div className="mx-auto max-w-7xl px-4 py-8 lg:px-6">
          <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Services could not be loaded right now. Please try again shortly.</div>
        </div>
      ) : (
        <ServiceShelf
          title="Explore services"
          subtitle="Only services currently active in the ServDeal catalogue are shown."
          services={services}
          loading={isLoading}
          emptyText="There are no active services to show right now."
        />
      )}
    </div>
  );
}
