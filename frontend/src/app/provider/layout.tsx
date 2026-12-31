'use client';

import { LayoutDashboard, User, Calendar, Wallet, Settings, LogOut, Wrench, Clock, Bell, Receipt } from 'lucide-react';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useEffect } from 'react';
import { Bell as BellIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

const navItems = [
  { href: '/provider', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/provider/bookings', label: 'Bookings', icon: Calendar },
  { href: '/provider/services', label: 'Services & Pricing', icon: Wrench },
  { href: '/provider/availability', label: 'Availability', icon: Clock },
  { href: '/provider/profile', label: 'Profile & KYC', icon: User },
  { href: '/provider/earnings', label: 'Earnings', icon: Wallet },
  { href: '/provider/settlements', label: 'Settlements', icon: Receipt },
  { href: '/provider/notifications', label: 'Notifications', icon: Bell },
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
  const activeJourneyId = (bookings || []).find((booking: { _id: string; status: string }) => booking.status === 'on_the_way')?._id;

  useEffect(() => {
    if (!providerProfile?.isOnline || !activeJourneyId || !navigator.geolocation) return;
    let active = true;
    const publishLocation = () => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (!active) return;
          api.patch(`/bookings/${activeJourneyId}/location`, {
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
  }, [providerProfile?.isOnline, activeJourneyId]);

  return null;
}

export default function ProviderLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, logout, isLoggedIn, isInitializing } = useAuth();

  useEffect(() => {
    if (!isInitializing && !isLoggedIn) router.replace('/login?redirect=/provider');
    else if (!isInitializing && isLoggedIn && user?.role !== 'provider') router.replace(user?.role === 'admin' || user?.role === 'superadmin' ? '/admin' : '/dashboard');
  }, [isLoggedIn, isInitializing, router, user?.role]);

  if (isInitializing || !isLoggedIn || user?.role !== 'provider') return null;
  const displayName = user?.name || 'Provider';

  return (
    <div className="sd-dashboard-shell flex min-h-screen flex-col bg-[#f4f6fb] lg:flex-row">
      <ProviderJourneyTracker />
      <DashboardSidebar items={navItems} dark mobileNav title="FIXING PROBLEMS, DELIVERING TRUST" profile={{ name: displayName, role: 'Service Provider', avatar: user?.avatar }} />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sd-dashboard-topbar sticky top-0 z-20 flex items-center justify-between gap-3 px-4 py-3 lg:px-7 lg:py-4">
          <div className="min-w-0">
            <h1 className="text-base font-bold text-brand-navy lg:text-xl">Provider Panel</h1>
            <p className="truncate text-xs text-slate-500 lg:text-sm">Welcome back, {displayName}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/provider/notifications" aria-label="Notifications" className="rounded-xl p-2 hover:bg-slate-100"><BellIcon className="h-5 w-5" /></Link>
            <button onClick={logout} className="rounded-xl p-2 hover:bg-slate-100" title="Logout" aria-label="Logout"><LogOut className="h-5 w-5 text-slate-600" /></button>
          </div>
        </header>
        <main className="sd-dashboard-content min-w-0 flex-1 overflow-x-hidden p-3 pb-6 sm:p-5 lg:p-7">{children}</main>
      </div>
    </div>
  );
}
