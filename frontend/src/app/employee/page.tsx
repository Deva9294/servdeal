'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Search, IdCard } from 'lucide-react';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';

type ServiceItem = { _id: string; name: string; slug: string; basePrice: number; shortDescription?: string; category?: { name?: string } };

export default function EmployeeCataloguePage() {
  const router = useRouter();
  const { user, isLoggedIn, isInitializing } = useAuth();
  const [query, setQuery] = useState('');
  const { data: services = [], isLoading } = useQuery<ServiceItem[]>({
    queryKey: ['employee-service-catalogue'],
    queryFn: async () => {
      const response = await api.get('/services');
      return response.data.data || [];
    },
  });

  useEffect(() => {
    if (!isInitializing && !isLoggedIn) router.replace('/login?redirect=/employee');
    else if (!isInitializing && isLoggedIn && user?.role !== 'employee') {
      router.replace(['admin', 'superadmin'].includes(user?.role || '') ? '/admin' : user?.role === 'provider' ? '/provider' : user?.role === 'worker' ? '/worker' : '/dashboard');
    }
  }, [isInitializing, isLoggedIn, user?.role, router]);

  const visible = useMemo(() => services.filter((service) =>
    `${service.name} ${service.category?.name || ''}`.toLowerCase().includes(query.trim().toLowerCase())
  ), [services, query]);

  if (isInitializing || !isLoggedIn || user?.role !== 'employee') return null;

  return (
    <main className="mx-auto min-h-screen max-w-6xl space-y-5 bg-slate-50 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-brand-orange">ServDeal Employee Workspace</p><h1 className="mt-1 text-2xl font-bold text-brand-navy">Master Service Catalogue</h1><p className="mt-1 text-sm text-slate-600">Browse the same active services customers can discover and providers can offer.</p></div><button onClick={() => router.push('/employee/id-card')} className="inline-flex items-center gap-2 rounded-xl bg-brand-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-navy/90"><IdCard className="h-4 w-4"/>My Employee ID</button></div>
      <Card className="p-4"><p className="text-xs text-slate-500">Active services available</p><p className="text-3xl font-bold text-brand-navy">{services.length}</p></Card>
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search all services" className="pl-10" /></div>
      {isLoading ? <p className="text-sm text-slate-500">Loading catalogue…</p> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visible.map((service) => <Card key={service._id} className="p-4"><p className="font-semibold text-brand-navy">{service.name}</p><p className="mt-1 text-xs text-slate-500">{service.category?.name || 'Service'}</p><p className="mt-2 text-sm text-slate-600">{service.shortDescription || 'Professional service available through ServDeal.'}</p><p className="mt-3 text-sm font-bold text-brand-orange">Starting at ₹{service.basePrice}</p></Card>)}</div>}
      {!isLoading && !visible.length && <p className="rounded-xl border border-dashed p-6 text-sm text-slate-500">No services match your search.</p>}
    </main>
  );
}
