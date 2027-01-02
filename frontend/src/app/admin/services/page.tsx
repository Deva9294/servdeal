'use client';

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Search, ToggleLeft, ToggleRight } from 'lucide-react';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

type ServiceItem = {
  _id: string;
  name: string;
  slug: string;
  basePrice: number;
  isActive: boolean;
  category?: { name?: string };
};

export default function AdminServicesPage() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [prices, setPrices] = useState<Record<string, string>>({});
  const { data: services = [], isLoading } = useQuery<ServiceItem[]>({
    queryKey: ['admin-service-catalogue'],
    queryFn: async () => {
      const response = await api.get('/services/admin/catalogue');
      return response.data.data || [];
    },
  });

  const { data: workerSkills = [] } = useQuery({ queryKey: ['admin-worker-skill-count'], queryFn: async () => { const response = await api.get('/skills', { params: { kind: 'worker' } }); return response.data.skills || []; } });

  const updateMutation = useMutation({
    mutationFn: async ({ id, update }: { id: string; update: { basePrice?: number; isActive?: boolean } }) => {
      const response = await api.patch(`/services/${id}`, update);
      return response.data.data as ServiceItem;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<ServiceItem[]>(['admin-service-catalogue'], (old = []) =>
        old.map((service) => service._id === updated._id ? updated : service));
      queryClient.invalidateQueries({ queryKey: ['services-by-category'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
      toast.success('Service catalogue updated');
    },
    onError: (error: unknown) => {
      const e = error as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message || 'Could not update service');
    },
  });

  const visible = useMemo(() => services.filter((service) =>
    `${service.name} ${service.slug} ${service.category?.name || ''}`.toLowerCase().includes(query.trim().toLowerCase())
  ), [services, query]);

  const savePrice = (service: ServiceItem) => {
    const raw = prices[service._id] ?? String(service.basePrice);
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 10000000) {
      toast.error('Enter a valid base price between ₹0 and ₹1,00,00,000');
      return;
    }
    updateMutation.mutate({ id: service._id, update: { basePrice: value } });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-brand-navy">Master Service Catalogue</h1>
        <p className="mt-1 text-sm text-slate-600">The catalogue contains 85 provider services and 68 worker-only skills (153 total entries). Provider-specific service prices remain in the Provider dashboard.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-slate-500">Provider services</p><p className="text-2xl font-bold">{services.length}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Active</p><p className="text-2xl font-bold text-green-700">{services.filter((s) => s.isActive).length}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Inactive</p><p className="text-2xl font-bold">{services.filter((s) => !s.isActive).length}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Worker skills</p><p className="text-2xl font-bold">{workerSkills.length}</p></Card>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search service, category or slug" className="pl-10" />
      </div>
      {isLoading ? <p className="text-sm text-slate-500">Loading catalogue…</p> : (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b p-4"><h2 className="font-semibold">All provider services</h2><span className="text-sm text-slate-500">{visible.length} shown</span></div>
          <div className="divide-y">
            {visible.map((service) => (
              <div key={service._id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_150px_auto] sm:items-center">
                <div className="min-w-0"><p className="font-semibold text-brand-navy">{service.name}</p><p className="text-xs text-slate-500">{service.category?.name || 'Uncategorised'} · {service.slug}</p></div>
                <div className="flex items-center gap-2"><span className="text-sm text-slate-500">₹</span><Input aria-label={`Base price for ${service.name}`} type="number" min="0" value={prices[service._id] ?? String(service.basePrice)} onChange={(event) => setPrices((old) => ({ ...old, [service._id]: event.target.value }))} /></div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" disabled={updateMutation.isPending} onClick={() => savePrice(service)}>Save price</Button>
                  <Button size="sm" variant={service.isActive ? 'outline' : 'primary'} disabled={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: service._id, update: { isActive: !service.isActive } })}>
                    {service.isActive ? <><ToggleRight className="mr-1 h-4 w-4" /> Active</> : <><ToggleLeft className="mr-1 h-4 w-4" /> Inactive</>}
                  </Button>
                </div>
              </div>
            ))}
            {!visible.length && <p className="p-6 text-sm text-slate-500">No matching services.</p>}
          </div>
        </Card>
      )}
    </div>
  );
}
