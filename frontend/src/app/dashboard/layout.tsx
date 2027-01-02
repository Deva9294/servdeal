'use client';

import {
  LayoutDashboard, Calendar, Wallet, MapPin, Star, Tag, Bell, HelpCircle, Settings, Gift, Coins, MessageCircle, LogOut,
  Wrench, GraduationCap, Users, BriefcaseBusiness, Navigation, RotateCcw, Receipt, ShieldCheck, Percent, RefreshCw,
} from 'lucide-react';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useCallback } from 'react';
import { Bell as BellIcon, MapPin as LocIcon } from 'lucide-react';
import { BRAND } from '@/lib/constants';
import { MobileNav } from '@/components/dashboard/MobileNav';
import { useAuth } from '@/hooks/useAuth';
import { useIdleTimer } from '@/hooks/useIdleTimer';

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/dashboard/bookings', label: 'My Bookings', icon: Calendar },
  { href: '/workers/find', label: 'Hire a Worker', icon: Users },
  { href: '/dashboard/worker-requests', label: 'Worker Requests', icon: BriefcaseBusiness },
  { href: '/dashboard/wallet', label: 'Wallet', icon: Wallet },
  { href: '/dashboard/deal-coins', label: 'Deal Coins', icon: Coins },
  { href: '/dashboard/cashback', label: 'Cashback', icon: Percent },
  { href: '/dashboard/refunds', label: 'My Refunds', icon: RotateCcw },
  { href: '/dashboard/warranties', label: 'Warranties', icon: ShieldCheck },
  { href: '/dashboard/invoices', label: 'Invoices', icon: Receipt },
  { href: '/dashboard/rebook', label: 'Rebook', icon: RefreshCw },
  { href: '/dashboard/addresses', label: 'My Addresses', icon: MapPin },
  { href: '/dashboard/reviews', label: 'Reviews', icon: Star },
  { href: '/dashboard/offers', label: 'Offers & Coupons', icon: Tag },
  { href: '/dashboard/chat', label: 'Chat', icon: MessageCircle },
  { href: '/tools', label: 'Tool Marketplace', icon: Wrench },
  { href: '/training', label: 'Training Center', icon: GraduationCap },
  { href: '/dashboard/notifications', label: 'Notifications', icon: Bell },
  { href: '/dashboard/support', label: 'Help & Support', icon: HelpCircle },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
  { href: '/dashboard/refer', label: 'Invite & Earn', icon: Gift },
];

export default function CustomerDashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, logout, isLoggedIn, isInitializing } = useAuth();
  useIdleTimer();
  const [liveCity, setLiveCity] = useState<string>(BRAND.defaultCity);
  const [locating, setLocating] = useState(false);

  const fetchCity = useCallback(() => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&zoom=10`, { headers: { 'Accept-Language': 'en' } });
        const data = await res.json();
        setLiveCity(data?.address?.city || data?.address?.town || data?.address?.village || data?.address?.county || data?.address?.state || BRAND.defaultCity);
      } catch { setLiveCity(BRAND.defaultCity); }
      finally { setLocating(false); }
    }, () => { setLiveCity(BRAND.defaultCity); setLocating(false); }, { timeout: 8000 });
  }, []);

  useEffect(() => {
    // Reuse the location label explicitly saved by the public navbar.
    // Do not request GPS again automatically when the customer opens the dashboard.
    try {
      const savedLocation = window.localStorage.getItem('servdeal.customer.location-label');
      if (savedLocation?.trim()) setLiveCity(savedLocation);
    } catch {
      // Keep the default city when browser storage is unavailable.
    }
  }, []);
  useEffect(() => {
    if (!isInitializing && !isLoggedIn) router.replace('/login?redirect=/dashboard');
    else if (!isInitializing && isLoggedIn && user?.role === 'provider') router.replace('/provider');
    else if (!isInitializing && isLoggedIn && ['admin', 'superadmin'].includes(user?.role || '')) router.replace('/admin');
  }, [isLoggedIn, isInitializing, router, user?.role]);

  if (isInitializing || !isLoggedIn || ['provider', 'admin', 'superadmin'].includes(user?.role || '')) return null;
  const firstLetter = user?.name?.charAt(0).toUpperCase() || 'U';
  const displayName = user?.name || 'User';

  return (
    <div className="flex min-h-screen bg-slate-50">
      <DashboardSidebar items={navItems} dark title="FIXING PROBLEMS, DELIVERING TRUST" />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-3 backdrop-blur sm:px-5 lg:px-6 lg:py-4">
          <button onClick={fetchCity} className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-medium sm:px-3 sm:text-sm" title="Refresh location">
            {locating ? <Navigation className="h-4 w-4 shrink-0 animate-spin text-brand-orange" /> : <LocIcon className="h-4 w-4 shrink-0 text-brand-orange" />}
            <span className="max-w-[110px] truncate sm:max-w-[180px]">{liveCity}</span>
          </button>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <Link href="/dashboard/notifications" aria-label="Notifications" className="rounded-xl p-2 hover:bg-slate-100"><BellIcon className="h-5 w-5" /></Link>
            <Link href="/dashboard/profile" className="flex min-w-0 items-center gap-2">
              {user?.avatar ? <img src={user.avatar} alt="Profile" className="h-8 w-8 rounded-full border border-brand-orange/30 object-cover sm:h-9 sm:w-9" /> : <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-orange text-sm font-semibold text-white sm:h-9 sm:w-9">{firstLetter}</div>}
              <span className="hidden max-w-36 truncate text-sm font-medium sm:block">Hi, {displayName}</span>
            </Link>
            <button onClick={logout} className="rounded-xl p-2 hover:bg-slate-100" title="Logout" aria-label="Logout"><LogOut className="h-5 w-5 text-slate-600" /></button>
          </div>
        </header>
        <main className="min-w-0 flex-1 overflow-x-hidden p-3 pb-24 sm:p-5 lg:p-6 lg:pb-6">{children}</main>
      </div>
      <MobileNav />
    </div>
  );
}
