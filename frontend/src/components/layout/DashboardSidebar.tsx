'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/brand/Logo';
import { cn } from '@/lib/utils';
import { LucideIcon, Star } from 'lucide-react';

export type NavItem = { href: string; label: string; icon: LucideIcon; badge?: number };
export type SidebarProfile = { name?: string; role?: string; avatar?: string; rating?: number; isOnline?: boolean };

export function DashboardSidebar({
  items,
  title,
  dark = false,
  profile,
  mobileNav = false,
}: {
  items: NavItem[];
  title?: string;
  dark?: boolean;
  profile?: SidebarProfile;
  mobileNav?: boolean;
}) {
  const pathname = usePathname();

  return (
    <aside className={cn(
      'sticky top-0 z-30 shrink-0 border-r shadow-[8px_0_28px_rgba(11,31,77,.035)]',
      mobileNav ? 'flex w-full flex-col border-b lg:min-h-screen lg:w-64 lg:border-b-0' : 'hidden w-64 flex-col lg:flex',
      dark ? 'bg-brand-navy text-white border-white/10' : 'bg-white/95 border-slate-200 backdrop-blur-xl'
    )}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 lg:block lg:p-5">
        <Logo monochrome={dark} />
        {title && <p className={cn('hidden mt-2 text-[10px] font-semibold tracking-[.12em] lg:block', dark ? 'text-white/55' : 'text-slate-400')}>{title}</p>}
        {profile && <div className="flex min-w-0 items-center gap-2 lg:hidden">
          {profile.avatar ? <Image src={profile.avatar} alt={profile.name || 'User'} width={32} height={32} className="h-8 w-8 shrink-0 rounded-full border border-white/20 object-cover" /> : <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-orange text-sm font-bold text-white">{(profile.name || 'U').charAt(0).toUpperCase()}</div>}
          <span className="max-w-32 truncate text-xs font-semibold">{profile.name || 'User'}</span>
        </div>}
      </div>

      {profile && <div className="hidden px-4 pb-5 lg:block">
        <div className="flex items-center gap-3">
          <div className="relative">
            {profile.avatar ? <Image src={profile.avatar} alt={profile.name || 'User'} width={48} height={48} className="h-12 w-12 rounded-full object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange text-lg font-bold text-white">{(profile.name || 'U').charAt(0).toUpperCase()}</div>}
            {profile.isOnline !== undefined && <span className={cn('absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2', dark ? 'border-brand-navy' : 'border-white', profile.isOnline ? 'bg-green-500' : 'bg-slate-400')} />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{profile.name || 'User'}</p>
            {profile.role && <p className="truncate text-xs text-slate-400">{profile.role}</p>}
            {profile.rating !== undefined && profile.rating > 0 && <div className="mt-0.5 flex items-center gap-1"><Star className="h-3 w-3 fill-amber-400 text-amber-400" /><span className="text-xs">{profile.rating.toFixed(1)}</span></div>}
          </div>
        </div>
      </div>}

      <nav className={cn(
        'min-w-0 flex-1',
        mobileNav ? 'flex flex-row gap-1.5 overflow-x-auto overscroll-x-contain px-3 pb-3 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:pb-4' : 'hidden space-y-1 overflow-y-auto px-3 pb-4 lg:block'
      )}>
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== '/admin' && item.href !== '/provider' && item.href !== '/dashboard' && pathname.startsWith(item.href + '/')) || (['/admin', '/provider', '/dashboard'].includes(item.href) && pathname === item.href);
          return <Link key={item.href} href={item.href} className={cn(
            'flex min-h-10 shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange lg:text-sm',
            mobileNav && 'whitespace-nowrap lg:whitespace-normal',
            dark ? active ? 'bg-brand-orange/20 text-orange-300' : 'text-white/70 hover:bg-white/10 hover:text-white' : active ? 'bg-orange-50 text-brand-orange' : 'text-slate-600 hover:bg-slate-50 hover:text-brand-navy'
          )}>
            <item.icon className="h-4 w-4 shrink-0 lg:h-5 lg:w-5" />
            <span>{item.label}</span>
            {item.badge ? <span className="ml-auto rounded-full bg-brand-orange px-2 py-0.5 text-[10px] text-white">{item.badge}</span> : null}
          </Link>;
        })}
      </nav>
    </aside>
  );
}
