'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { BRAND } from '@/lib/constants';

const slides = [
  {
    eyebrow: 'SERVDEAL • PROFESSIONAL PEST CONTROL & DISINFECTION',
    title: 'Safe & effective pest control solutions.',
    description: 'Get help with termites, rodents, cockroaches, bedbugs and other pests from trained service professionals.',
    action: 'Book pest inspection',
    href: '/services',
    image: '/images/hero/hero-pest-control.webp',
    alt: 'Pest control professional treating a home for insects and pests',
    position: 'center',
  },
  {
    eyebrow: 'SERVDEAL • ONE-STOP HOME & COMMERCIAL SERVICES',
    title: 'Your all-in-one service partner.',
    description: 'From cleaning and electrical to plumbing, repair, pest control and painting — expert care whenever you need it.',
    action: 'Explore all services',
    href: '/services',
    image: '/images/hero/hero-all-services.webp',
    alt: 'ServDeal home and commercial service professionals',
    position: 'center',
  },
  {
    eyebrow: 'SERVDEAL • AGRICULTURAL & FARM WORKER SERVICES',
    title: 'Kheti badi & farm labor solutions.',
    description: 'Find local help for harvesting, sowing, tractor operations, crop care and seasonal farm work.',
    action: 'Hire farm workers',
    href: '/services',
    image: '/images/hero/hero-farm-workers.webp',
    alt: 'Local farm workers providing agricultural and harvesting services',
    position: 'center',
  },
  {
    eyebrow: 'SERVDEAL • TRUSTED DOMESTIC HELP & CAREGIVING',
    title: 'Verified house help, cooks & caregivers.',
    description: 'Find experienced home cooks, cleaning professionals, babysitters and dedicated caregivers.',
    action: 'Find trusted help',
    href: '/services',
    image: '/images/hero/hero-house-help.webp',
    alt: 'House help and caregiver providing trusted domestic support',
    position: 'center',
  },
];

export function HeroSection() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const current = slides[active];

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActive((index) => (index + 1) % slides.length), 5500);
    return () => window.clearInterval(timer);
  }, [active, paused]);

  const move = (direction: number) => setActive((index) => (index + direction + slides.length) % slides.length);

  return (
    <section className="sd-page relative overflow-hidden pb-7 pt-5 sm:pb-10 sm:pt-8">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-20 h-72 w-72 rounded-full bg-orange-300/20 blur-3xl" />
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="sd-home-hero relative isolate grid min-h-[430px] overflow-hidden rounded-[28px] border border-white/70 bg-[#f6f9ff] shadow-[0_24px_70px_rgba(11,31,77,.13)] sm:min-h-[490px] sm:grid-cols-[.92fr_1.08fr] sm:rounded-[32px]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false); }}>
          <div className="relative z-10 flex flex-col justify-center px-6 py-9 sm:px-10 sm:py-12 lg:px-12">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#0b1f4d]/10 bg-white/80 px-3 py-1.5 text-[10px] font-bold tracking-wide text-[#0b1f4d] shadow-sm sm:text-xs">
              <Sparkles className="h-3.5 w-3.5 text-[#ff7a00]" /> {current.eyebrow}
            </span>
            <h1 key={current.title} className="sd-hero-copy mt-5 max-w-xl text-4xl font-extrabold leading-[1.08] tracking-[-.045em] text-[#0b1f4d] sm:text-5xl lg:text-[3.55rem]">{current.title}</h1>
            <p className="mt-4 max-w-lg text-sm leading-7 text-slate-600 sm:text-base sm:leading-7">{current.description}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={current.href} className="inline-flex items-center gap-2 rounded-xl bg-[#1760c5] px-5 py-3.5 text-sm font-bold text-white shadow-[0_9px_24px_rgba(23,96,197,.25)] transition hover:-translate-y-0.5 hover:bg-[#0b4eaa]">
                {current.action} <ArrowRight className="h-4 w-4" />
              </Link>
              <span className="inline-flex items-center gap-2 rounded-xl border border-[#0b1f4d]/10 bg-white/80 px-4 py-3 text-sm font-semibold text-[#0b1f4d]"><MapPin className="h-4 w-4 text-[#ff7a00]" /> {BRAND.defaultCity}</span>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Verified professionals</span>
              <span className="hidden h-4 w-px bg-slate-300 sm:block" />
              <span>Transparent service booking</span>
            </div>
            <div className="mt-7 flex items-center gap-2" aria-label="Choose hero slide">
              {slides.map((slide, index) => (
                <button key={slide.eyebrow} type="button" aria-label={`Show slide ${index + 1}`} aria-pressed={active === index} onClick={() => setActive(index)} className={`h-2 rounded-full transition-all ${active === index ? 'w-8 bg-[#ff7a00]' : 'w-2 bg-[#0b1f4d]/25 hover:bg-[#0b1f4d]/50'}`} />
              ))}
              <span className="ml-2 text-[11px] font-semibold tabular-nums text-slate-500">{String(active + 1).padStart(2, '0')} / 04</span>
            </div>
          </div>
          <div className="relative min-h-[245px] overflow-hidden bg-[#eaf0f8] sm:min-h-full" onTouchStart={(event) => { touchStartX.current = event.changedTouches[0]?.clientX ?? null; }} onTouchEnd={(event) => { const startX = touchStartX.current; const endX = event.changedTouches[0]?.clientX; touchStartX.current = null; if (startX === null || endX === undefined) return; const delta = endX - startX; if (Math.abs(delta) > 45) move(delta < 0 ? 1 : -1); }}>
            {slides.map((slide, index) => (
              <div key={slide.image} aria-hidden={active !== index} className={`absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none ${active === index ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
                <img src={slide.image} alt={slide.alt} loading={index === 0 ? "eager" : "lazy"} fetchPriority={index === 0 ? "high" : "auto"} className="h-full w-full object-contain" style={{ objectPosition: slide.position }} />
                <div className="absolute inset-0 bg-gradient-to-r from-[#f6f9ff]/35 via-transparent to-[#0b1f4d]/10 sm:from-[#f6f9ff]/10" />
              </div>
            ))}
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0b1f4d]/35 to-transparent sm:hidden" />
            <div className="absolute bottom-4 right-4 z-10 flex gap-2">
              <button type="button" aria-label="Previous slide" onClick={() => move(-1)} className="grid h-10 w-10 place-items-center rounded-full border border-white/70 bg-white/85 text-[#0b1f4d] shadow-lg backdrop-blur transition hover:bg-white"><ArrowLeft className="h-4 w-4" /></button>
              <button type="button" aria-label="Next slide" onClick={() => move(1)} className="grid h-10 w-10 place-items-center rounded-full border border-white/70 bg-white/85 text-[#0b1f4d] shadow-lg backdrop-blur transition hover:bg-white"><ArrowRight className="h-4 w-4" /></button>
            </div>
            <div className="absolute right-4 top-4 hidden rounded-xl border border-white/60 bg-white/75 px-3 py-2 text-[11px] font-bold text-[#0b1f4d] shadow-lg backdrop-blur sm:block">SERVDEAL • TRUSTED CARE</div>
          </div>
        </div>
      </div>
    </section>
  );
}
