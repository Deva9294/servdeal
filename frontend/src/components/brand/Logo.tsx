'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { BRAND } from '@/lib/constants';
import { cn } from '@/lib/utils';

export function Logo({ className, showTagline = false, monochrome = false }: { className?: string; showTagline?: boolean; monochrome?: boolean }) {
  const [imgError, setImgError] = useState(false);
  return (
    <Link
      href="/"
      aria-label={`${BRAND.name} home`}
      className={cn('inline-flex min-w-0 max-w-full items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-orange', className)}
    >
      {imgError ? (
        <span className={cn('inline-flex items-center whitespace-nowrap text-lg font-extrabold tracking-tight sm:text-xl', monochrome ? 'text-white' : 'text-brand-navy')}>
          <span className="mr-0.5 text-brand-orange">S</span>ervDeal
        </span>
      ) : (
        <Image
          src={monochrome ? '/images/logo-mono.png' : '/images/logo.png'}
          alt={BRAND.name}
          width={180}
          height={56}
          sizes="(max-width: 640px) 132px, 180px"
          className={cn('block h-8 w-auto max-w-[148px] object-contain sm:h-9 sm:max-w-[180px]', monochrome && 'brightness-0 invert')}
          onError={() => setImgError(true)}
          priority
        />
      )}
      {showTagline && (
        <span className={cn('hidden max-w-44 border-l pl-3 text-[9px] font-semibold uppercase leading-4 tracking-[.13em] xl:block', monochrome ? 'border-white/20 text-white/65' : 'border-slate-200 text-brand-navy/65')}>
          {BRAND.tagline}
        </span>
      )}
    </Link>
  );
}
