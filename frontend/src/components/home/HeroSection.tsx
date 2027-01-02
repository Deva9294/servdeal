'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, ChevronLeft, ChevronRight, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

const slides = [
  { image: '/images/hero/hero-pest-control.webp', alt: 'ServDeal pest control service options', label: 'Pest control' },
  { image: '/images/hero/hero-all-services.webp', alt: 'Home and commercial services available through ServDeal', label: 'Everyday services' },
  { image: '/images/hero/hero-farm-workers.webp', alt: 'Agricultural and farm worker services', label: 'Farm services' },
  { image: '/images/hero/hero-house-help.webp', alt: 'Domestic help and caregiving services', label: 'Home assistance' },
];

export function HeroSection() {
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState('');
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const router = useRouter();

  const showPrevious = useCallback(() => setActive((index) => (index - 1 + slides.length) % slides.length), []);
  const showNext = useCallback(() => setActive((index) => (index + 1) % slides.length), []);

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(showNext, 5500);
    return () => window.clearInterval(timer);
  }, [paused, showNext]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = query.trim();
    router.push(value ? `/services?q=${encodeURIComponent(value)}` : '/services');
  };

  const handleTouchEnd = (endX: number) => {
    const startX = touchStartX.current;
    touchStartX.current = null;
    if (startX === null || Math.abs(endX - startX) < 45) return;
    if (endX < startX) showNext();
    else showPrevious();
  };

  const current = slides[active];

  return (
    <section aria-label="Discover ServDeal services" className="bg-[var(--sd-market-page)] pb-5 sm:pb-8">
      <div className="mx-auto max-w-[1440px] px-4 pt-6 sm:px-6 sm:pt-9 lg:px-8">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,420px)] lg:items-end lg:gap-10">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-bold tracking-wide text-orange-800">
              <Sparkles className="h-3.5 w-3.5" /> LOCAL SERVICES, MADE SIMPLE
            </p>
            <h1 className="mt-4 text-3xl font-extrabold leading-[1.12] tracking-tight text-[var(--sd-market-ink)] sm:text-4xl lg:text-5xl">
              Trusted help for the work that matters.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--sd-market-muted)] sm:text-base">
              Discover services, compare available professionals and manage your booking in one place.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[var(--sd-market-muted)]">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Provider verification</span>
              <span className="inline-flex items-center gap-1.5"><Sparkles className="h-4 w-4 text-orange-600" /> Simple booking experience</span>
            </div>
          </div>
          <form onSubmit={submitSearch} role="search" className="flex min-w-0 items-center gap-2 rounded-2xl border border-[var(--sd-market-border)] bg-[var(--sd-market-surface)] p-2 shadow-[var(--sd-market-shadow-card)]">
            <Search className="ml-2 h-5 w-5 shrink-0 text-[var(--sd-market-muted)]" aria-hidden="true" />
            <label htmlFor="servdeal-hero-search" className="sr-only">Search services</label>
            <input
              id="servdeal-hero-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="What service do you need?"
              className="min-w-0 flex-1 bg-transparent px-1 py-3 text-sm text-[var(--sd-market-ink)] outline-none placeholder:text-slate-400"
            />
            <button type="submit" className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[var(--sd-market-accent)] px-4 py-3 text-sm font-bold text-white transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2">
              Search <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>

      <div
        className="relative mx-auto mt-6 w-full max-w-[1440px] overflow-hidden bg-[var(--sd-market-navy)] shadow-[var(--sd-market-shadow-raised)] sm:mt-8 sm:rounded-[28px] lg:mt-9"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
        }}
        onTouchStart={(event) => { touchStartX.current = event.changedTouches[0]?.clientX ?? null; }}
        onTouchEnd={(event) => { const endX = event.changedTouches[0]?.clientX; if (endX !== undefined) handleTouchEnd(endX); }}
      >
        <div className="relative aspect-[16/6] min-h-[190px] w-full overflow-hidden sm:aspect-[16/5.7] sm:min-h-[260px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.img
              key={current.image}
              src={current.image}
              alt={current.alt}
              width={1440}
              height={540}
              loading={active === 0 ? 'eager' : 'lazy'}
              fetchPriority={active === 0 ? 'high' : 'auto'}
              draggable={false}
              initial={{ opacity: 0, scale: 1.035, filter: 'blur(3px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.985, filter: 'blur(2px)' }}
              transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 block h-full w-full select-none object-cover"
            />
          </AnimatePresence>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-[#081a3b]/75 via-[#081a3b]/25 to-transparent px-4 pb-4 pt-12 sm:px-7 sm:pb-6">
          <div className="min-w-0">
            <span className="inline-flex rounded-full border border-white/30 bg-[#0b1f4d]/50 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
              {current.label}
            </span>
            <p className="mt-2 hidden text-sm font-semibold text-white drop-shadow sm:block">Find the right service for your next task.</p>
          </div>
          <div className="pointer-events-auto flex shrink-0 items-center gap-2">
            <button type="button" onClick={showPrevious} aria-label="Previous hero slide" className="grid h-9 w-9 place-items-center rounded-full border border-white/60 bg-[#0b1f4d]/65 text-white backdrop-blur transition hover:bg-[#0b1f4d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-10 sm:w-10">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" onClick={showNext} aria-label="Next hero slide" className="grid h-9 w-9 place-items-center rounded-full border border-white/60 bg-[#0b1f4d]/65 text-white backdrop-blur transition hover:bg-[#0b1f4d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-10 sm:w-10">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-1.5 sm:top-4" aria-label="Choose hero slide">
          {slides.map((slide, index) => (
            <button
              key={slide.image}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`Show slide ${index + 1}: ${slide.label}`}
              aria-current={active === index ? 'true' : undefined}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span aria-hidden="true" className={`block h-1.5 rounded-full transition-all ${active === index ? 'w-7 bg-white' : 'w-1.5 bg-white/65 hover:bg-white'}`} />
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto mt-4 flex max-w-[1440px] flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 text-xs font-medium text-[var(--sd-market-muted)] sm:mt-5 sm:gap-x-8">
        <span>Explore local services</span>
        <span className="hidden h-1 w-1 rounded-full bg-slate-300 sm:block" />
        <Link href="/services" className="inline-flex items-center gap-1 font-bold text-[var(--sd-market-navy)] hover:text-[var(--sd-market-accent)]">Browse all services <ArrowRight className="h-3.5 w-3.5" /></Link>
        <span className="hidden h-1 w-1 rounded-full bg-slate-300 sm:block" />
      </div>
    </section>
  );
}
