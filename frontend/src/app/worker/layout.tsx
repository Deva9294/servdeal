'use client';

import {
  LayoutDashboard, User, Briefcase, Wallet, Star, Clock, Bell, Settings, LogOut, Wrench, IdCard, Users,
} from 'lucide-react';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Bell as BellIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useIdleTimer } from '@/hooks/useIdleTimer';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

const navItems = [
  { href: '/worker', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/worker/profile', label: 'My Profile', icon: User },
  { href: '/worker/card', label: 'My ID Card', icon: IdCard },
  { href: '/worker/jobs', label: 'Find Jobs', icon: Briefcase },
  { href: '/worker/requests', label: 'Customer Requests', icon: Users },
  { href: '/worker/bookings', label: 'My Bookings', icon: Wrench },
  { href: '/worker/earnings', label: 'Earnings', icon: Wallet },
  { href: '/worker/reviews', label: 'Reviews', icon: Star },
  { href: '/worker/availability', label: 'Availability', icon: Clock },
  { href: '/worker/notifications', label: 'Notifications', icon: Bell },
  { href: '/worker/settings', label: 'Settings', icon: Settings },
];

export default function WorkerLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, logout, isLoggedIn, isInitializing } = useAuth();
  useIdleTimer();

  useEffect(() => {
    if (!isInitializing && !isLoggedIn) router.replace('/login?redirect=/worker');
    else if (!isInitializing && isLoggedIn && user?.role !== 'worker') {
      router.replace(user?.role === 'provider' ? '/provider' : ['admin', 'superadmin'].includes(user?.role || '') ? '/admin' : '/dashboard');
    }
  }, [isLoggedIn, isInitializing, router, user?.role]);

  const { data: availableJobCount = 0 } = useQuery({
    queryKey: ['worker-sidebar-available-jobs'],
    queryFn: async () => {
      const [jobsResponse, applicationsResponse] = await Promise.all([
        api.get('/matching/jobs?radiusKm=20'),
        api.get('/workers/applications'),
      ]);
      const matches = jobsResponse.data.matches || [];
      const appliedIds = new Set<string>((applicationsResponse.data.applications || []).map((job: { _id: string }) => job._id));
      return matches.filter((match: { job?: { _id?: string } }) => {
        const id = match.job?._id;
        return Boolean(id) && !appliedIds.has(id as string);
      }).length;
    },
    refetchInterval: 15000,
    staleTime: 5000,
    retry: 1,
  });
  const { data: workerPresence } = useQuery({
    queryKey: ['worker-location-presence'],
    queryFn: async () => {
      const response = await api.get('/workers/me');
      return response.data.worker as { availableForWork?: boolean; locationVerificationStatus?: string };
    },
    enabled: !isInitializing && isLoggedIn && user?.role === 'worker',
    refetchInterval: 30_000,
    staleTime: 10_000,
  });

  useEffect(() => {
    if (!workerPresence?.availableForWork || workerPresence.locationVerificationStatus !== 'verified') return;
    const heartbeat = () => {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(
        (position) => {
          void api.post('/workers/location/heartbeat', {
            location: { type: 'Point', coordinates: [position.coords.longitude, position.coords.latitude] },
          }).catch(() => undefined);
        },
        () => undefined,
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
      );
    };
    heartbeat();
    const timer = window.setInterval(heartbeat, 60_000);
    return () => window.clearInterval(timer);
  }, [workerPresence?.availableForWork, workerPresence?.locationVerificationStatus]);

  const workerNavItems = navItems.map((item) => item.href === '/worker/jobs'
    ? { ...item, badge: availableJobCount }
    : item);

  if (isInitializing || !isLoggedIn || user?.role !== 'worker') return null;

  const displayName = user?.name || 'Worker';
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      <DashboardSidebar
        items={workerNavItems}
        dark
        mobileNav
        title="FIXING PROBLEMS, DELIVERING TRUST"
        profile={{
          name: displayName,
          role: 'Skilled Worker',
          avatar: user?.avatar,
          isOnline: Boolean(workerPresence?.availableForWork && workerPresence?.locationVerificationStatus === 'verified'),
        }}
      />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-5 lg:px-7 lg:py-4">
          <div>
            <h1 className="text-xl font-bold text-brand-navy">Worker Panel</h1>
            <p className="text-sm text-slate-500">Welcome back, {displayName}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button aria-label="Notifications" onClick={() => router.push('/worker/notifications')} className="relative rounded-xl p-2 hover:bg-slate-100">
              <BellIcon className="h-5 w-5" />
            </button>
            {user?.avatar ? (
              <img src={user.avatar} alt="Profile" className="h-9 w-9 rounded-full object-cover border border-brand-orange/30" />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-orange text-white font-medium">
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}
            <button onClick={logout} className="rounded-lg p-2 hover:bg-slate-100" title="Logout">
              <LogOut className="h-5 w-5 text-slate-600" />
            </button>
          </div>
        </header>
        <main className="min-w-0 flex-1 overflow-x-hidden p-3 pb-6 sm:p-5 lg:p-7">{children}</main>
      </div>
    </div>
  );
}
