'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { MapPin, Plus, RefreshCw } from 'lucide-react';

interface City { _id: string; name: string; state: string; slug: string; isActive: boolean; }

export default function AdminSettingsPage() {
  const qc = useQueryClient();
  const [newCity, setNewCity] = useState({ name: '', state: '' });
  const { data: cities = [], isLoading, refetch } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: async () => (await api.get('/admin/cities')).data.data as City[],
  });
  const createCity = useMutation({
    mutationFn: async () => api.post('/admin/cities', newCity),
    onSuccess: async () => { setNewCity({ name: '', state: '' }); toast.success('City added to ServDeal coverage.'); await qc.invalidateQueries({ queryKey: ['admin-cities'] }); },
    onError: (error: unknown) => { const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message; toast.error(message || 'Could not add city.'); },
  });
  const toggleCity = useMutation({
    mutationFn: async (city: City) => api.patch(`/admin/cities/${city._id}`, { isActive: !city.isActive }),
    onSuccess: async () => { toast.success('City availability updated.'); await qc.invalidateQueries({ queryKey: ['admin-cities'] }); },
    onError: (error: unknown) => { const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message; toast.error(message || 'Could not update city.'); },
  });

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold text-brand-navy">Platform Settings</h1><p className="mt-1 text-sm text-slate-500">Manage ServDeal launch cities and review platform payment configuration.</p></div>
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 font-semibold text-brand-navy"><MapPin className="h-5 w-5 text-brand-orange" /> City Management</h2><p className="text-sm text-slate-500">Add serviceable cities and enable or pause a city without deleting its records.</p></div><Button variant="outline" size="sm" onClick={() => refetch()}><RefreshCw className="mr-1 h-4 w-4" /> Refresh</Button></div>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Input placeholder="City name" value={newCity.name} onChange={(e) => setNewCity((v) => ({ ...v, name: e.target.value }))} />
          <Input placeholder="State" value={newCity.state} onChange={(e) => setNewCity((v) => ({ ...v, state: e.target.value }))} />
          <Button onClick={() => createCity.mutate()} disabled={createCity.isPending || !newCity.name.trim() || !newCity.state.trim()}><Plus className="mr-1 h-4 w-4" /> {createCity.isPending ? 'Adding...' : 'Add City'}</Button>
        </div>
        {isLoading ? <Skeleton className="h-32" /> : cities.length === 0 ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No cities configured yet. Add the first launch city above.</p> : <div className="divide-y rounded-xl border border-slate-200">{cities.map((city) => <div key={city._id} className="flex flex-wrap items-center justify-between gap-3 p-3"><div><p className="font-medium">{city.name}, {city.state}</p><p className="text-xs text-slate-500">Slug: {city.slug}</p></div><div className="flex items-center gap-3"><Badge status={city.isActive ? 'active' : 'cancelled'}>{city.isActive ? 'Active' : 'Paused'}</Badge><Button size="sm" variant="outline" disabled={toggleCity.isPending} onClick={() => toggleCity.mutate(city)}>{city.isActive ? 'Pause city' : 'Activate city'}</Button></div></div>)}</div>}
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold text-brand-navy">Payment & settlement policy</h2>
        <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg border p-3"><p className="text-xs text-slate-500">Platform commission</p><p className="mt-1 text-xl font-bold">2%</p></div><div className="rounded-lg border p-3"><p className="text-xs text-slate-500">GST on platform commission</p><p className="mt-1 text-xl font-bold">18%</p></div></div>
        <p className="text-sm text-slate-600">GST is calculated on the platform commission, not on the full booking amount. Settlement figures are calculated by the backend policy and shown in Earnings and Provider Settlements.</p>
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">PayU merchant credentials must be configured as private environment variables in the Render backend service. They are intentionally not editable or displayed in this dashboard. Never paste payment secrets here.</p>
      </Card>
      <Card className="space-y-2 p-5"><h2 className="font-semibold text-brand-navy">Security and operations</h2><p className="text-sm text-slate-600">Admin access is role-protected. Database backup scheduling and staff permission management are not exposed as working controls until their audited backend workflows are implemented.</p></Card>
    </div>
  );
}
