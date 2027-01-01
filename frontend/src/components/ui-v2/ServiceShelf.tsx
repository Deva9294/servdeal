'use client';

import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Clock3, Star } from 'lucide-react';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import type { MarketplaceService } from '@/lib/marketplace/adapters';

export type CatalogueService = {
  _id?: string;
  name: string;
  slug: string;
  icon?: string;
  color?: string;
  shortDescription?: string;
  basePrice?: number;
  rating?: number;
  reviewCount?: number;
  duration?: string;
  image?: string;
};

export function ServiceShelf({ title, subtitle, services, loading = false, emptyText = 'No active services are available here yet.' }: {
  title: string;
  subtitle?: string;
  services: MarketplaceService[];
  loading?: boolean;
  emptyText?: string;
}) {
  const imageFor = (service: MarketplaceService) => {
    if (service.image) return service.image;
    const key = `${service.name} ${service.slug}`.toLowerCase();
    if (/farm|agri|tractor|harvest|crop|kheti/.test(key)) return 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=640&q=78';
    if (/clean|maid|cook|caregiv|house.?help/.test(key)) return 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=640&q=78';
    if (/plumb|carpent|handyman|repair|electric|ac|appliance|paint/.test(key)) return 'https://images.unsplash.com/photo-1607472586893-edb57bdc0e39?auto=format&fit=crop&w=640&q=78';
    return 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=640&q=78';
  };

  return (
    <section className="py-8 sm:py-10">
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="mb-5 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
          </div>
          <Link href="/services" className="sd-focus inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-orange-700">
            See all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {loading ? (
          <div className="sd-scroll-shelf flex gap-3 overflow-x-auto pb-2">
            {Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-48 w-40 shrink-0 animate-pulse rounded-[22px] bg-white ring-1 ring-slate-200" />)}
          </div>
        ) : services.length ? (
          <div className="sd-scroll-shelf flex snap-x snap-mandatory gap-3 overflow-x-auto pb-3">
            {services.map((service) => (
              <Link key={service.id} href={`/services/${service.slug}`} className="sd-focus sd-surface group w-44 shrink-0 snap-start rounded-[22px] p-4 transition hover:-translate-y-1 hover:shadow-lg sm:w-52">
                <div className="relative h-28 overflow-hidden rounded-2xl bg-slate-100 sm:h-32">
                  <img src={imageFor(service)} alt={service.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  <div className="absolute bottom-2 left-2 flex h-8 w-8 items-center justify-center rounded-xl border border-white/70 bg-white/90 text-orange-700 shadow-sm backdrop-blur">
                    <ServiceIcon name={service.icon || 'Sparkles'} className="!h-8 !w-8 bg-transparent" iconClassName="h-4 w-4" />
                  </div>
                </div>
                <h3 className="mt-4 line-clamp-2 min-h-10 text-sm font-bold text-slate-900">{service.name}</h3>
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{Number(service.rating || 0).toFixed(1)}</span>
                  {service.duration && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{service.duration}</span>}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500">Starting <strong className="text-sm text-slate-900">₹{service.startingPrice ?? '—'}</strong></span>
                  <span aria-label={`View ${service.name}`} className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-600 text-white"><ArrowUpRight className="h-4 w-4" /></span>
                </div>
              </Link>
            ))}
          </div>
        ) : <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">{emptyText}</p>}
      </div>
    </section>
  );
}
