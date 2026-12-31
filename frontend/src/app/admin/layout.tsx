'use client';

import {
  LayoutDashboard, Users, Wrench, Calendar, DollarSign, Star, FileText, Bell, Settings, Ticket, LogOut, Wallet, Receipt, AlertTriangle,
  RotateCcw, ShieldCheck, BarChart3,
} from 'lucide-react';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar';
import { Input } from '@/components/ui/Input';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Link from 'next/link';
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
  { href: '/admin/bookings', label: 'Bookings', icon: Calendar },
  { href: '/admin/earnings', label: 'Earnings', icon: DollarSign },
  { href: '/admin/settlements', label: 'Provider Settlements', icon: Receipt },
  { href: '/admin/reviews', label: 'Reviews', icon: Star },
  { href: '/admin/wallet/transactions', label: 'Wallet Transactions', icon: Wallet },
  { href: '/admin/wallet/payment-logs', label: 'Payment Logs', icon: Receipt },
  { href: '/admin/wallet/failed-payments', label: 'Failed Payments', icon: AlertTriangle },
  { href: '/admin/analytics/retention', label: 'Retention Analytics', icon: BarChart3 },
  { href: '/admin/analytics/cities', label: 'City-wise Analytics', icon: BarChart3 },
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
  const [globalSearch, setGlobalSearch] = useState('');
  useIdleTimer();
  const { data: stats } = useQuery({
    queryKey: ['admin-sidebar-stats'],
    queryFn: async () => { const res = await api.get('/admin/dashboard'); return res.data.data; },
    staleTime: 60000,
  });
  const pendingVerifications = stats?.pendingVerifications || 0;
  const navItems = baseNavItems.map((item) => item.href === '/admin/providers' && pendingVerifications > 0 ? { ...item, badge: pendingVerifications } : item);

  useEffect(() => {
    if (!isInitializing && !isLoggedIn) router.replace('/login?redirect=/admin');
    else if (!isInitializing && isLoggedIn && !['admin', 'superadmin'].includes(user?.role || '')) router.replace(user?.role === 'provider' ? '/provider' : '/dashboard');
  }, [isLoggedIn, isInitializing, router, user?.role]);

  if (isInitializing || !isLoggedIn || !['admin', 'superadmin'].includes(user?.role || '')) return null;
  const firstLetter = user?.name?.charAt(0).toUpperCase() || 'A';
  const displayName = user?.name || 'Admin';

  return (
    <div className="sd-dashboard-shell flex min-h-screen flex-col bg-[#f4f6fb] lg:flex-row">
      <DashboardSidebar items={navItems} dark mobileNav title="FIXING PROBLEMS, DELIVERING TRUST" />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sd-dashboard-topbar sticky top-0 z-20 flex items-center justify-between gap-3 px-4 py-3 lg:px-7 lg:py-4">
          <h1 className="text-base font-bold text-brand-navy lg:text-xl">Admin Dashboard</h1>
          <form className="relative hidden max-w-md flex-1 md:block" onSubmit={(event) => { event.preventDefault(); const query = globalSearch.trim(); if (query) router.push(`/admin/users?search=${encodeURIComponent(query)}`); }}>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input placeholder="Search users by name, phone, email or city..." className="pl-10" value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} />
          </form>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/admin/notifications" aria-label="Notifications" className="rounded-xl p-2 hover:bg-slate-100"><BellIcon className="h-5 w-5" /></Link>
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-navy text-white">{firstLetter}</div>
              <div className="hidden text-sm md:block"><p className="font-semibold">{displayName}</p><p className="text-xs text-slate-500">{user?.role || 'admin'}</p></div>
            </div>
            <button onClick={logout} className="rounded-xl p-2 hover:bg-slate-100" title="Logout" aria-label="Logout"><LogOut className="h-5 w-5 text-slate-600" /></button>
          </div>
        </header>
        <main className="sd-dashboard-content min-w-0 flex-1 overflow-x-hidden p-3 pb-6 sm:p-5 lg:p-7">{children}</main>
      </div>
    </div>
  );
}
