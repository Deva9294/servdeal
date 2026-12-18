'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import api from '@/lib/api';
import { BRAND } from '@/lib/constants';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import type { CatalogueService } from '@/components/ui-v2/ServiceShelf';

export function HeroSection() {
  const { data = [], isLoading } = useQuery({
    queryKey: ['active-service-catalogue'],
    queryFn: async () => {
      const response = await api.get('/services');
      return (response.data?.data || []) as CatalogueService[];
    },
    staleTime: 60_000,
  });
  const quickServices = data.slice(0, 8);

  return (
    <section className="sd-page pb-7 pt-5 sm:pb-10 sm:pt-8">
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="sd-espresso relative overflow-hidden rounded-[28px] px-5 py-8 sm:px-9 sm:py-11">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border-[36px] border-white/5" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 right-1/4 h-64 w-64 rounded-full bg-orange-400/10 blur-3xl" />
          <div className="relative max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-orange-100">
              <Sparkles className="h-3.5 w-3.5" /> Your local service marketplace
            </span>
            <h1 className="mt-5 max-w-xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl">Care for your home, made simpler.</h1>
            <p className="mt-3 max-w-lg text-sm leading-6 text-white/75 sm:text-base">Find nearby professionals for the services you need. Compare availability, book with confidence and follow your service request.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/services" className="inline-flex items-center gap-2 rounded-full bg-[#e17a3c] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#c9662e]">Explore services <ArrowRight className="h-4 w-4" /></Link>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-3 text-sm text-white/85"><MapPin className="h-4 w-4 text-orange-200" />{BRAND.defaultCity}</span>
            </div>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/70">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-orange-200" /> Verified professionals</span>
              <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-orange-200" /> Nearby service discovery</span>
            </div>
          </div>
        </div>

        <div className="mt-7 flex items-end justify-between gap-3">
          <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-orange-700">Browse by need</p><h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">What can we help with?</h2></div>
          <Link href="/services" className="text-sm font-semibold text-orange-700">All services <ArrowRight className="ml-1 inline h-4 w-4" /></Link>
        </div>
        {isLoading ? (
          <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-4 md:grid-cols-8">{Array.from({length:8}).map((_,i)=><div key={i} className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />)}</div>
        ) : quickServices.length ? (
          <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-4 md:grid-cols-8">
            {quickServices.map((service) => (
              <Link key={service._id || service.slug} href={`/services/${service.slug}`} className="sd-focus flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-stone-200/80 bg-white px-2 py-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 text-orange-700"><ServiceIcon name={service.icon || 'Sparkles'} className={service.color || 'bg-orange-50 text-orange-700'} iconClassName="h-5 w-5" /></span>
                <span className="line-clamp-2 text-[11px] font-semibold leading-4 text-slate-800 sm:text-xs">{service.name}</span>
              </Link>
            ))}
          </div>
        ) : <p className="mt-4 rounded-2xl bg-white p-5 text-sm text-slate-500">Active services will appear here when the catalogue is available.</p>}
      </div>
    </section>
  );
}
