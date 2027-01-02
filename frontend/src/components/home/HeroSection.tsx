'use client';

import Link from 'next/link';
import { ArrowRight, Search, ShieldCheck, Users } from 'lucide-react';

export function HeroSection() {
  return (
    <section aria-label="Discover ServDeal workers" className="bg-[#fff8ef]">
      <div className="mx-auto grid max-w-[1440px] items-center gap-5 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[1fr_1fr] lg:gap-10 lg:px-10 lg:py-14">
        <div className="relative z-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/80 px-3 py-1.5 text-xs font-bold uppercase tracking-[.12em] text-[#b45309]">
            <ShieldCheck className="h-4 w-4" /> Trusted local help
          </span>
          <h1 className="mt-5 max-w-2xl text-4xl font-extrabold leading-[1.08] tracking-tight text-[#101828] sm:text-5xl lg:text-[3.6rem]">
            Fixing Problems,<br />Delivering <span className="text-[#ff7a00]">Trust</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
            Find available workers for home, farm, construction and everyday work. Connect with trusted local people through ServDeal.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/workers/find" className="inline-flex items-center gap-2 rounded-xl bg-[#ff7a00] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-200 transition hover:-translate-y-0.5 hover:bg-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2">
              Find workers <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/services" className="inline-flex items-center gap-2 rounded-xl border border-[#0b1f4d]/15 bg-white px-6 py-3.5 text-sm font-bold text-[#0b1f4d] transition hover:border-orange-300 hover:bg-orange-50">
              Explore services
            </Link>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 text-orange-600" /> Worker discovery</span>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Verified profiles</span>
            <span className="inline-flex items-center gap-1.5"><Search className="h-4 w-4 text-[#0b1f4d]" /> Nearby search</span>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-[650px]">
          <div aria-hidden="true" className="absolute inset-8 rounded-full bg-orange-200/50 blur-3xl" />
          <img src="/images/hero/hero-all-services.webp" alt="ServDeal professional ready to help with everyday services" width={1440} height={540} fetchPriority="high" className="relative block h-auto w-full rounded-[28px] object-contain" />
        </div>
      </div>
    </section>
  );
}
