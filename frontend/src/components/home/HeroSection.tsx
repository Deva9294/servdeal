'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, MapPin, ShieldCheck, Sparkles, Clock3, BadgeCheck } from 'lucide-react';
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
    <section className="sd-page relative overflow-hidden pb-10 pt-6 sm:pb-14 sm:pt-10">
      <div aria-hidden="true" className="pointer-events-none absolute -left-28 top-10 h-72 w-72 rounded-full bg-orange-200/40 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-28 top-0 h-96 w-96 rounded-full bg-blue-100/70 blur-3xl" />
      <div className="relative mx-auto max-w-7xl px-4 lg:px-6">
        <div className="sd-hero-panel relative overflow-hidden rounded-[30px] px-5 py-9 sm:px-10 sm:py-14 lg:px-14 lg:py-16">
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-24 h-80 w-80 rounded-full border-[42px] border-white/[.06]" />
          <div aria-hidden="true" className="pointer-events-none absolute bottom-[-130px] right-[18%] h-80 w-80 rounded-full bg-orange-500/20 blur-3xl" />
          <div className="relative grid gap-10 lg:grid-cols-[1.15fr_.85fr] lg:items-center">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-[11px] font-bold uppercase tracking-[.16em] text-orange-100">
                <Sparkles className="h-3.5 w-3.5" /> Fixing Problems, Delivering Trust
              </span>
              <h1 className="mt-6 max-w-2xl text-[2.45rem] font-extrabold leading-[1.06] tracking-[-.045em] text-white sm:text-5xl lg:text-[3.65rem]">
                Trusted local help. <span className="text-orange-300">Right when</span> you need it.
              </h1>
              <p className="mt-5 max-w-xl text-sm leading-7 text-white/75 sm:text-base">
                Discover nearby service professionals, review clear estimates and manage every booking in one simple place.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/services" className="inline-flex items-center gap-2 rounded-full bg-brand-orange px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-950/20 transition hover:-translate-y-0.5 hover:bg-orange-600">
                  Explore services <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/how-it-works" className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-white/15">
                  How it works
                </Link>
              </div>
              <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 text-xs font-medium text-white/75">
                <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-orange-300" /> Verified providers</span>
                <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-orange-300" /> Nearby discovery</span>
                <span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4 text-orange-300" /> Booking updates</span>
              </div>
            </div>
            <div className="relative hidden lg:block">
              <div className="absolute -inset-5 rounded-[34px] bg-white/[.04] blur-xl" />
              <div className="relative rounded-[28px] border border-white/15 bg-white/[.08] p-5 shadow-2xl backdrop-blur-sm">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div><p className="text-xs text-white/55">SERVDEAL DISCOVERY</p><p className="mt-1 text-lg font-bold text-white">Services around you</p></div>
                  <span className="rounded-full bg-emerald-400/15 px-3 py-1.5 text-[11px] font-bold text-emerald-200"><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-300" /> Live catalogue</span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {['Home repairs','Cleaning','Beauty & wellness','Appliance care'].map((label,i)=><div key={label} className="rounded-2xl border border-white/10 bg-white/[.07] p-4"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-400/15 text-orange-200"><BadgeCheck className="h-5 w-5" /></div><p className="mt-3 text-sm font-semibold text-white">{label}</p><p className="mt-1 text-[11px] text-white/45">Explore available services</p></div>)}
                </div>
                <div className="mt-4 rounded-2xl bg-white p-4 text-brand-navy">
                  <div className="flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wider text-slate-400">Your next step</span><ArrowRight className="h-4 w-4 text-brand-orange" /></div>
                  <p className="mt-1 font-bold">Find the right professional</p><p className="mt-1 text-xs text-slate-500">Choose a service to see eligible local providers.</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-9 flex items-end justify-between gap-3">
          <div><p className="text-[11px] font-bold uppercase tracking-[.18em] text-orange-700">Start exploring</p><h2 className="mt-1 text-xl font-extrabold tracking-tight text-brand-navy sm:text-2xl">What can we help with?</h2></div>
          <Link href="/services" className="inline-flex items-center gap-1 text-sm font-bold text-orange-700 hover:text-orange-800">All services <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {isLoading ? (
          <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-4 md:grid-cols-8">{Array.from({length:8}).map((_,i)=><div key={i} className="h-28 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />)}</div>
        ) : quickServices.length ? (
          <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-4 md:grid-cols-8">
            {quickServices.map((service) => (
              <Link key={service._id || service.slug} href={`/services/${service.slug}`} className="sd-focus group flex min-w-0 flex-col items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-2 py-4 text-center shadow-[0_5px_20px_rgba(11,31,77,.045)] transition duration-200 hover:-translate-y-1 hover:border-orange-200 hover:shadow-[0_12px_28px_rgba(11,31,77,.10)]">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-700 transition group-hover:bg-brand-orange group-hover:text-white"><ServiceIcon name={service.icon || 'Sparkles'} className={service.color || 'bg-orange-50 text-orange-700'} iconClassName="h-5 w-5" /></span>
                <span className="line-clamp-2 text-[11px] font-bold leading-4 text-slate-800 sm:text-xs">{service.name}</span>
              </Link>
            ))}
          </div>
        ) : <p className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">Active services will appear here when the catalogue is available.</p>}
        <p className="mt-3 text-[11px] text-slate-500">Discover services currently active in {BRAND.defaultCity} and nearby areas.</p>
      </div>
    </section>
  );
}
