'use client';

import { useEffect, useRef, useState } from 'react';

const slides = [
  { image: '/images/hero/hero-pest-control.webp', alt: 'Pest control service' },
  { image: '/images/hero/hero-all-services.webp', alt: 'Home and commercial services' },
  { image: '/images/hero/hero-farm-workers.webp', alt: 'Agricultural and farm worker services' },
  { image: '/images/hero/hero-house-help.webp', alt: 'Domestic help and caregiving services' },
];

export function HeroSection() {
  const [active, setActive] = useState(0);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActive((index) => (index + 1) % slides.length), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const showPrevious = () => setActive((index) => (index - 1 + slides.length) % slides.length);
  const showNext = () => setActive((index) => (index + 1) % slides.length);

  const handleTouchEnd = (endX: number) => {
    const startX = touchStartX.current;
    touchStartX.current = null;
    if (startX === null) return;
    const delta = endX - startX;
    if (Math.abs(delta) < 45) return;
    if (delta < 0) showNext();
    else showPrevious();
  };

  const current = slides[active];

  return (
    <section
      aria-label="ServDeal services"
      className="relative mx-auto my-3 h-[clamp(230px,42vw,520px)] w-[calc(100%-1.5rem)] max-w-[1440px] overflow-hidden rounded-2xl border border-[#0b1f4d]/10 bg-[#0b1f4d] shadow-[0_18px_48px_rgba(11,31,77,0.16)] sm:my-5 sm:w-[calc(100%-2.5rem)] sm:rounded-[28px] lg:rounded-[32px]"
      onTouchStart={(event) => { touchStartX.current = event.changedTouches[0]?.clientX ?? null; }}
      onTouchEnd={(event) => { const endX = event.changedTouches[0]?.clientX; if (endX !== undefined) handleTouchEnd(endX); }}
    >
      <img
        key={current.image}
        src={current.image}
        alt={current.alt}
        loading={active === 0 ? 'eager' : 'lazy'}
        fetchPriority={active === 0 ? 'high' : 'auto'}
        className="absolute inset-0 block h-full w-full object-contain object-center"
        draggable={false}
      />

      <button
        type="button"
        onClick={showPrevious}
        aria-label="Previous slide"
        className="absolute left-3 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/50 bg-[#0b1f4d]/65 text-white shadow-lg backdrop-blur-sm transition hover:bg-[#0b1f4d]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:left-5 sm:h-12 sm:w-12"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>

      <button
        type="button"
        onClick={showNext}
        aria-label="Next slide"
        className="absolute right-3 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/50 bg-[#0b1f4d]/65 text-white shadow-lg backdrop-blur-sm transition hover:bg-[#0b1f4d]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:right-5 sm:h-12 sm:w-12"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>
    </section>
  );
}
