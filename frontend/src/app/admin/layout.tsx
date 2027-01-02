'use client';

import {
  LayoutDashboard, Users, Wrench, Calendar, DollarSign, Star, FileText, Bell, Settings, Ticket, LogOut, Wallet, Receipt, AlertTriangle, Image as ImageIcon,
  RotateCcw, ShieldCheck, BarChart3, HardHat,
} from 'lucide-react';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar';
import { Input } from '@/components/ui/Input';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Search, Bell as BellIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useIdleTimer } from '@/hooks/useIdleTimer';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

const baseNavItems = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/providers', label: 'Providers', icon: Wrench },
  { href: '/admin/services', label: 'Service Catalogue', icon: Wrench },
  { href: '/admin/worker-skills', label: 'Worker Skill Images', icon: ImageIcon },
  { href: '/admin/bookings', label: 'Bookings', icon: Calendar },
  { href: '/admin/earnings', label: 'Earnings', icon: DollarSign },
  { href: '/admin/provider-payouts', label: 'Provider Payouts', icon: Wallet },
  { href: '/admin/workers', label: 'Worker KYC Review', icon: HardHat },
  { href: '/admin/worker-payouts', label: 'Worker Payouts', icon: Wallet },
  { href: '/admin/reviews', label: 'Reviews', icon: Star },
  { href: '/admin/wallet/transactions', label: 'Wallet Transactions', icon: Wallet },
  { href: '/admin/wallet/payment-logs', label: 'Payment Logs', icon: Receipt },
  { href: '/admin/wallet/failed-payments', label: 'Failed Payments', icon: AlertTriangle },
  { href: '/admin/analytics/retention', label: 'Retention Analytics', icon: BarChart3 },
  { href: '/admin/refunds', label: 'Refund Requests', icon: RotateCcw },
  { href: '/admin/warranties', label: 'Warranties', icon: ShieldCheck },
  { href: '/admin/cms', label: 'CMS Pages', icon: FileText },
  { href: '/admin/notifications', label: 'Notifications', icon: Bell },
  { href: '/admin/tickets', label: 'Support Tickets', icon: Ticket },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, logout, isLoggedIn, isInitializing } = useAuth();
  useIdleTimer();
  const { data: stats } = useQuery({
    queryKey: ['admin-sidebar-stats'],
    queryFn: async () => { const res = await api.get('/admin/dashboard'); return res.data.data; },
    staleTime: 60000,
  });
  const { data: pendingPayouts = 0 } = useQuery({
    queryKey: ['admin-sidebar-pending-payouts'],
    queryFn: async () => {
      const res = await api.get('/admin/provider-payouts', { params: { status: 'pending' } });
      return Array.isArray(res.data.data) ? res.data.data.length : 0;
    },
    refetchInterval: 30000,
  });
  const pendingVerifications = stats?.pendingVerifications || 0;
  const navItems = baseNavItems.map((item) => {
    if (item.href === '/admin/providers' && pendingVerifications > 0) return { ...item, badge: pendingVerifications };
    if (item.href === '/admin/provider-payouts' && pendingPayouts > 0) return { ...item, badge: pendingPayouts };
    return item;
  });

  useEffect(() => {
    if (!isInitializing && !isLoggedIn) router.replace('/login?redirect=/admin');
    else if (!isInitializing && isLoggedIn && !['admin', 'superadmin'].includes(user?.role || '')) router.replace(user?.role === 'provider' ? '/provider' : '/dashboard');
  }, [isLoggedIn, isInitializing, router, user?.role]);

  if (isInitializing || !isLoggedIn || !['admin', 'superadmin'].includes(user?.role || '')) return null;
  const firstLetter = user?.name?.charAt(0).toUpperCase() || 'A';
  const displayName = user?.name || 'Admin';

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      <DashboardSidebar items={navItems} dark mobileNav title="FIXING PROBLEMS, DELIVERING TRUST" />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:px-7 lg:py-4">
          <h1 className="text-base font-bold text-brand-navy lg:text-xl">Admin Dashboard</h1>
          <div className="relative hidden max-w-md flex-1 md:block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input placeholder="Search here..." className="pl-10" />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button aria-label="Notifications" className="rounded-xl p-2 hover:bg-slate-100"><BellIcon className="h-5 w-5" /></button>
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-navy text-white">{firstLetter}</div>
              <div className="hidden text-sm md:block"><p className="font-semibold">{displayName}</p><p className="text-xs text-slate-500">{user?.role || 'admin'}</p></div>
            </div>
            <button onClick={logout} className="rounded-xl p-2 hover:bg-slate-100" title="Logout" aria-label="Logout"><LogOut className="h-5 w-5 text-slate-600" /></button>
          </div>
        </header>
        <main className="min-w-0 flex-1 overflow-x-hidden p-3 pb-6 sm:p-5 lg:p-7">{children}</main>
      </div>
    </div>
  );
}
