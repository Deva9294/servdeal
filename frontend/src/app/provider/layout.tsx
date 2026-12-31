'use client';

import { LayoutDashboard, User, Calendar, Wallet, Settings, LogOut, Store, IdCard } from 'lucide-react';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Bell as BellIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

const navItems = [
  { href: '/provider', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/provider/bookings', label: 'Bookings', icon: Calendar },
  { href: '/provider/profile', label: 'Profile & KYC', icon: User },
  { href: '/provider/storefront', label: 'My Storefront', icon: Store },
  { href: '/provider/id-card', label: 'My ID Card', icon: IdCard },
  { href: '/provider/earnings', label: 'Earnings', icon: Wallet },
  { href: '/provider/settings', label: 'Settings', icon: Settings },
];

function ProviderJourneyTracker() {
  const { data: providerProfile } = useQuery({
    queryKey: ['provider-profile'],
    queryFn: async () => (await api.get('/providers/me')).data.data,
    staleTime: 30000,
  });
  const { data: bookings } = useQuery({
    queryKey: ['provider-bookings'],
    queryFn: async () => (await api.get('/bookings/provider')).data.data,
    refetchInterval: 15000,
  });
  const hasActiveJourney = (bookings || []).some((booking: { status: string }) => booking.status === 'on_the_way');

  useEffect(() => {
    if (!providerProfile?.isOnline || !hasActiveJourney || !navigator.geolocation) return;
    let active = true;
    const publishLocation = () => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (!active) return;
          api.patch('/providers/location', {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          }).catch(() => undefined);
        },
        () => undefined,
        { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 }
      );
    };
    publishLocation();
    const intervalId = window.setInterval(publishLocation, 45000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [providerProfile?.isOnline, hasActiveJourney]);

  return null;
}

export default function ProviderLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, logout, isLoggedIn, isInitializing } = useAuth();

  useEffect(() => {
    if (!isInitializing && !isLoggedIn) router.replace('/login?redirect=/provider');
    else if (!isInitializing && isLoggedIn && user?.role !== 'provider') router.replace(user?.role === 'admin' || user?.role === 'superadmin' ? '/admin' : '/dashboard');
  }, [isLoggedIn, isInitializing, router, user?.role]);

  const { data: providerBookings } = useQuery({
    queryKey: ['provider-bookings'],
    queryFn: async () => (await api.get('/bookings/provider')).data.data,
    refetchInterval: 10000,
    staleTime: 5000,
  });
  const newBookingCount = (providerBookings || []).filter((booking: { status: string }) => booking.status === 'pending').length;
  const providerNavItems = navItems.map((item) => item.href === '/provider/bookings'
    ? { ...item, badge: newBookingCount }
    : item);

  if (isInitializing || !isLoggedIn || user?.role !== 'provider') return null;
  const displayName = user?.name || 'Provider';
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      <ProviderJourneyTracker />
      <DashboardSidebar items={providerNavItems} dark mobileNav title="FIXING PROBLEMS, DELIVERING TRUST" profile={{ name: displayName, role: 'Service Provider', avatar: user?.avatar }} />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:px-7 lg:py-4">
          <div className="min-w-0">
            <h1 className="text-base font-bold text-brand-navy lg:text-xl">Provider Panel</h1>
            <p className="truncate text-xs text-slate-500 lg:text-sm">Welcome back, {displayName}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button aria-label="Notifications" onClick={() => router.push('/provider/notifications')} className="rounded-xl p-2 hover:bg-slate-100"><BellIcon className="h-5 w-5" /></button>
            <button onClick={logout} className="rounded-xl p-2 hover:bg-slate-100" title="Logout" aria-label="Logout"><LogOut className="h-5 w-5 text-slate-600" /></button>
          </div>
        </header>
        <main className="min-w-0 flex-1 overflow-x-hidden p-3 pb-6 sm:p-5 lg:p-7">{children}</main>
      </div>
    </div>
  );
}
