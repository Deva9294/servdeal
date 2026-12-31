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

  const handleTouchEnd = (endX: number) => {
    const startX = touchStartX.current;
    touchStartX.current = null;
    if (startX === null) return;
    const delta = endX - startX;
    if (Math.abs(delta) < 45) return;
    setActive((index) => (index + (delta < 0 ? 1 : -1) + slides.length) % slides.length);
  };

  const current = slides[active];

  return (
    <section
      aria-label="ServDeal services"
      className="relative h-[260px] w-full overflow-hidden bg-[#0b1f4d] sm:h-[400px] lg:h-[520px]"
      onTouchStart={(event) => { touchStartX.current = event.changedTouches[0]?.clientX ?? null; }}
      onTouchEnd={(event) => { const endX = event.changedTouches[0]?.clientX; if (endX !== undefined) handleTouchEnd(endX); }}
    >
      <img
        key={current.image}
        src={current.image}
        alt={current.alt}
        loading={active === 0 ? 'eager' : 'lazy'}
        fetchPriority={active === 0 ? 'high' : 'auto'}
        className="absolute inset-0 block h-full w-full object-cover object-center"
        draggable={false}
      />
    </section>
  );
}
