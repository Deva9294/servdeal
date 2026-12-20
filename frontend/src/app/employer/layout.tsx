'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Logo } from '@/components/brand/Logo';
import { LogOut, BriefcaseBusiness } from 'lucide-react';

export default function EmployerLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, logout, isLoggedIn, isInitializing } = useAuth();

  useEffect(() => {
    if (!isInitializing && !isLoggedIn) {
      router.replace('/login?redirect=/employer');
    } else if (!isInitializing && isLoggedIn && user?.role !== 'employer') {
      router.replace(['admin', 'superadmin'].includes(user?.role || '') ? '/admin' : user?.role === 'worker' ? '/worker' : '/dashboard');
    }
  }, [isInitializing, isLoggedIn, router, user?.role]);

  if (isInitializing || !isLoggedIn || user?.role !== 'employer') return null;
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3"><Logo /><span className="hidden h-7 w-px bg-slate-200 sm:block"/><span className="hidden items-center gap-2 text-sm font-semibold text-brand-navy sm:flex"><BriefcaseBusiness className="h-4 w-4 text-brand-orange"/> Employer Workspace</span></div>
          <div className="flex items-center gap-3"><span className="hidden max-w-40 truncate text-sm font-medium text-slate-600 sm:block">{user?.name || "Employer"}</span><button onClick={logout} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-orange-200 hover:bg-orange-50 hover:text-brand-orange" aria-label="Logout"><LogOut className="h-4 w-4"/><span className="hidden sm:inline">Logout</span></button></div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-3 py-5 sm:px-5 sm:py-7 lg:px-7">{children}</main>
    </div>
  );
}
