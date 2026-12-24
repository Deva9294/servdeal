'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/brand/Logo';
import { cn } from '@/lib/utils';
import { LucideIcon, Star, ChevronRight } from 'lucide-react';

export type NavItem = { href: string; label: string; icon: LucideIcon; badge?: number };
export type SidebarProfile = { name?: string; role?: string; avatar?: string; rating?: number; isOnline?: boolean };

export function DashboardSidebar({ items, title, dark = false, profile, mobileNav = false }: {
  items: NavItem[]; title?: string; dark?: boolean; profile?: SidebarProfile; mobileNav?: boolean;
}) {
  const pathname = usePathname();

  return (
    <aside className={cn(
      'sd-sidebar sticky top-0 z-30 shrink-0 border-r',
      mobileNav ? 'flex w-full flex-col border-b lg:min-h-screen lg:w-[276px] lg:border-b-0' : 'hidden w-[276px] flex-col lg:flex',
      dark ? 'sd-sidebar-dark border-white/10' : 'border-slate-200 bg-white'
    )}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 lg:block lg:px-5 lg:pt-6 lg:pb-5">
        <Logo monochrome={dark} />
        {title && <p className={cn('mt-2 hidden text-[9px] font-bold tracking-[.18em] lg:block', dark ? 'text-white/45' : 'text-slate-400')}>{title}</p>}
        {profile && <div className="flex min-w-0 items-center gap-2 lg:hidden">
          {profile.avatar ? <Image src={profile.avatar} alt={profile.name || 'User'} width={32} height={32} className="h-8 w-8 shrink-0 rounded-full border border-white/20 object-cover" /> : <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-orange text-sm font-bold text-white">{(profile.name || 'U').charAt(0).toUpperCase()}</div>}
          <span className="max-w-32 truncate text-xs font-semibold">{profile.name || 'User'}</span>
        </div>}
      </div>

      {profile && <div className="hidden px-5 pb-5 lg:block">
        <div className={cn('rounded-2xl border p-4',dark?'border-white/10 bg-white/[.06]':'border-slate-200 bg-slate-50')}>
          <div className="flex items-center gap-3">
            <div className="relative">
              {profile.avatar ? <Image src={profile.avatar} alt={profile.name || 'User'} width={48} height={48} className="h-12 w-12 rounded-2xl object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-orange text-lg font-bold text-white">{(profile.name || 'U').charAt(0).toUpperCase()}</div>}
              {profile.isOnline !== undefined && <span className={cn('absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-[3px]', dark?'border-[#0b1f4d]':'border-white',profile.isOnline?'bg-emerald-400':'bg-slate-400')} />}
            </div>
            <div className="min-w-0">
              <p className={cn('truncate text-sm font-bold',dark?'text-white':'text-brand-navy')}>{profile.name || 'User'}</p>
              {profile.role && <p className={cn('truncate text-xs',dark?'text-white/50':'text-slate-500')}>{profile.role}</p>}
              {profile.rating !== undefined && profile.rating > 0 && <div className="mt-1 flex items-center gap-1"><Star className="h-3 w-3 fill-amber-400 text-amber-400" /><span className="text-xs">{profile.rating.toFixed(1)}</span></div>}
            </div>
          </div>
        </div>
      </div>}

      <nav aria-label="Dashboard navigation" className={cn('min-w-0 flex-1',mobileNav?'flex flex-row gap-1.5 overflow-x-auto overscroll-x-contain px-3 pb-3 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:px-4 lg:pb-5':'hidden space-y-1 overflow-y-auto px-4 pb-5 lg:block')}>
        <p className={cn('hidden px-3 pb-2 text-[10px] font-extrabold uppercase tracking-[.18em] lg:block',dark?'text-white/35':'text-slate-400')}>Workspace</p>
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== '/admin' && item.href !== '/provider' && item.href !== '/dashboard' && pathname.startsWith(item.href + '/')) || (['/admin','/provider','/dashboard'].includes(item.href) && pathname === item.href);
          return <Link key={item.href} href={item.href} aria-current={active?'page':undefined} className={cn(
            'sd-nav-link group relative flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all lg:text-[13px]',
            mobileNav && 'whitespace-nowrap lg:whitespace-normal',
            dark ? active?'bg-white/12 text-white shadow-inner':'text-white/65 hover:bg-white/[.07] hover:text-white' : active?'bg-orange-50 text-brand-navy':'text-slate-600 hover:bg-slate-50 hover:text-brand-navy'
          )}>
            {active && <span className="absolute bottom-2 left-0 top-2 w-[3px] rounded-full bg-brand-orange" />}
            <item.icon className={cn('h-[18px] w-[18px] shrink-0',active?'text-brand-orange':'opacity-75')} />
            <span>{item.label}</span>
            {item.badge ? <span className="ml-auto rounded-full bg-brand-orange px-2 py-0.5 text-[10px] font-bold text-white">{item.badge}</span> : <ChevronRight className="ml-auto hidden h-3.5 w-3.5 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-50 lg:block" />}
          </Link>;
        })}
      </nav>
      <div className={cn('hidden px-5 pb-5 lg:block',dark?'text-white/35':'text-slate-400')}><p className="text-[9px] font-bold uppercase tracking-[.18em]">ServDeal Solution Pvt Ltd</p><p className="mt-1 text-[10px]">Fixing Problems, Delivering Trust</p></div>
    </aside>
  );
}
