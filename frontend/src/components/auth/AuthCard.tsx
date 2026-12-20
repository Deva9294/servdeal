'use client';

import Link from 'next/link';
import { Logo } from '@/components/brand/Logo';
import { Card } from '@/components/ui/Card';

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-[calc(100vh-80px)] items-center justify-center overflow-hidden bg-gradient-to-br from-slate-50 via-white to-orange-50 px-4 py-12">
      <div className="relative w-full max-w-lg">
        <div className="mb-8 flex justify-center">
          <Link href="/">
            <Logo />
          </Link>
        </div>
        <Card className="rounded-2xl border border-slate-100 bg-white p-6 shadow-xl shadow-slate-900/10 sm:p-8">
          <div className="mb-2"><span className="inline-flex rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold tracking-wide text-brand-orange">SERVDEAL ACCOUNT</span></div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-navy sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-slate-600">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 border-t border-slate-100 pt-6 text-center text-sm">{footer}</div>}
        </Card>
      </div>
    </div>
  );
}
