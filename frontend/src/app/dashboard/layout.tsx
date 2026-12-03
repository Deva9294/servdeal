'use client';

import {
  LayoutDashboard, Calendar, Wallet, MapPin, Star, Tag, Bell, HelpCircle, Settings, Gift, MessageCircle, LogOut,
  Wrench, GraduationCap, Navigation, RotateCcw, Receipt, ShieldCheck, Percent, RefreshCw,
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
  { href: '/dashboard/wallet', label: 'Wallet', icon: Wallet },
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
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&zoom=10`,
            { headers: { 'Accept-Language': 'en' } }
          );
          const data = await res.json();
          const city =
            data?.address?.city ||
            data?.address?.town ||
            data?.address?.village ||
            data?.address?.county ||
            data?.address?.state ||
            BRAND.defaultCity;
          setLiveCity(city);
        } catch {
          setLiveCity(BRAND.defaultCity);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLiveCity(BRAND.defaultCity);
        setLocating(false);
      },
      { timeout: 8000 }
    );
  }, []);

  useEffect(() => {
    fetchCity();
  }, [fetchCity]);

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
      <DashboardSidebar items={navItems} />
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b bg-white px-6 py-4">
          <button
            onClick={fetchCity}
            className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm"
            title="Click to refresh location"
          >
            {locating ? (
              <Navigation className="h-4 w-4 animate-spin text-brand-orange" />
            ) : (
              <LocIcon className="h-4 w-4 text-brand-orange" />
            )}
            <span className="max-w-[120px] truncate">{liveCity}</span>
          </button>
          <div className="flex items-center gap-4">
            <button className="relative"><BellIcon className="h-5 w-5" /></button>
            <Link href="/dashboard/profile" className="flex items-center gap-2">
              {user?.avatar ? (
                <img src={user.avatar} alt="Profile" className="h-9 w-9 rounded-full object-cover border border-brand-orange/30" />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-orange text-white font-medium">{firstLetter}</div>
              )}
              <span className="text-sm font-medium">Hi, {displayName}</span>
            </Link>
            <button onClick={logout} className="rounded-lg p-2 hover:bg-slate-100" title="Logout">
              <LogOut className="h-5 w-5 text-slate-600" />
            </button>
          </div>
        </header>
        <div className="flex-1 p-6 pb-24 lg:pb-6">{children}</div>
      </div>
      <MobileNav />
    </div>
  );
}
