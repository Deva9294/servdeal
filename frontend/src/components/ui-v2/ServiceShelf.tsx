'use client';

import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Clock3, Star } from 'lucide-react';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import type { MarketplaceService } from '@/lib/marketplace/adapters';

export function ServiceShelf({ title, subtitle, services, loading = false, emptyText = 'No active services are available here yet.', compact = false }: {
  title: string;
  subtitle?: string;
  services: MarketplaceService[];
  loading?: boolean;
  emptyText?: string;
  compact?: boolean;
}) {
  const imageFor = (service: MarketplaceService) => {
    if (service.image) return service.image;
    const key = `${service.name} ${service.category || ''} ${service.slug}`.toLowerCase();
    if (/farm|agri|tractor|harvest|crop|kheti|garden/.test(key)) return 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=720&q=82';
    if (/clean|maid|cook|caregiv|house.?help|kitchen/.test(key)) return 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=720&q=82';
    if (/plumb|pipe|bathroom/.test(key)) return 'https://images.unsplash.com/photo-1607472586893-edb57bdc0e39?auto=format&fit=crop&w=720&q=82';
    if (/electric|wiring|ac|appliance|repair/.test(key)) return 'https://images.unsplash.com/photo-1621905251189-236bf8be1a1a?auto=format&fit=crop&w=720&q=82';
    if (/paint/.test(key)) return 'https://images.unsplash.com/photo-1562259949-e8e7689d7828?auto=format&fit=crop&w=720&q=82';
    if (/carpent|wood|furniture/.test(key)) return 'https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=720&q=82';
    if (/construct|mason|building/.test(key)) return 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=720&q=82';
    if (/vehicle|car|bike|driver/.test(key)) return 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&w=720&q=82';
    return 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=720&q=82';
  };
  return (
    <section className={compact ? 'pt-6' : 'py-8 sm:py-10'}>
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#0b1f4d] sm:text-2xl">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
          </div>
          <Link href="/services" className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-orange-700 hover:text-orange-800">View all <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: compact ? 4 : 8 }).map((_, index) => <div key={index} className="h-40 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />)}</div>
        ) : services.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {services.map((service) => (
              <Link key={service.id} href={`/services/${service.slug}`} className="group min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_5px_18px_rgba(11,31,77,.045)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(11,31,77,.12)]">
                <div className={compact ? 'relative h-28 overflow-hidden sm:h-36' : 'relative h-36 overflow-hidden sm:h-44'}>
                  <img src={imageFor(service)} alt={service.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/65 to-transparent" />
                  <span className="absolute bottom-2 left-3 right-3 line-clamp-1 text-sm font-bold text-white drop-shadow">{service.name}</span>
                  <span className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-orange-700 shadow-sm"><ServiceIcon name={service.icon || 'Sparkles'} className="!h-8 !w-8 bg-transparent" iconClassName="h-4 w-4" /></span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <span className="min-w-0 truncate text-xs font-medium text-slate-500">{service.category || 'Home service'}</span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-700 transition group-hover:bg-orange-600 group-hover:text-white"><ArrowUpRight className="h-4 w-4" /></span>
                </div>
              </Link>
            ))}
          </div>
        ) : <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">{emptyText}</p>}
      </div>
    </section>
  );
}
