'use client';

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Search, ToggleLeft, ToggleRight, Upload, Image as ImageIcon } from 'lucide-react';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

type ServiceItem = { _id: string; name: string; slug: string; basePrice: number; isActive: boolean; image?: string; category?: { name?: string } };

export default function AdminServicesPage() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [prices, setPrices] = useState<Record<string, string>>({});
  const { data: services = [], isLoading } = useQuery<ServiceItem[]>({
    queryKey: ['admin-service-catalogue'],
    queryFn: async () => { const response = await api.get('/services/admin/catalogue'); return response.data.data || []; },
  });
  const updateMutation = useMutation({
    mutationFn: async ({ id, update }: { id: string; update: { basePrice?: number; isActive?: boolean } }) => (await api.patch(`/services/${id}`, update)).data.data as ServiceItem,
    onSuccess: (updated) => {
      queryClient.setQueryData<ServiceItem[]>(['admin-service-catalogue'], (old = []) => old.map((s) => s._id === updated._id ? updated : s));
      queryClient.invalidateQueries({ queryKey: ['active-service-catalogue'] });
      queryClient.invalidateQueries({ queryKey: ['services-by-category'] });
      toast.success('Catalogue updated');
    },
    onError: (error: unknown) => { const e = error as { response?: { data?: { message?: string } } }; toast.error(e.response?.data?.message || 'Could not update service'); },
  });
  const imageMutation = useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) => {
      const body = new FormData(); body.append('image', file);
      return (await api.post(`/services/${id}/image`, body, { headers: { 'Content-Type': 'multipart/form-data' } })).data.data as ServiceItem;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<ServiceItem[]>(['admin-service-catalogue'], (old = []) => old.map((s) => s._id === updated._id ? updated : s));
      queryClient.invalidateQueries({ queryKey: ['active-service-catalogue'] });
      toast.success('Image saved. It will appear wherever this service is displayed.');
    },
    onError: (error: unknown) => { const e = error as { response?: { data?: { message?: string } } }; toast.error(e.response?.data?.message || 'Image upload failed. Check Cloudinary storage settings.'); },
  });
  const visible = useMemo(() => services.filter((s) => `${s.name} ${s.slug} ${s.category?.name || ''}`.toLowerCase().includes(query.trim().toLowerCase())), [services, query]);
  const savePrice = (service: ServiceItem) => {
    const value = Number(prices[service._id] ?? service.basePrice);
    if (!Number.isFinite(value) || value < 0 || value > 10000000) { toast.error('Enter a valid base price between ₹0 and ₹1,00,00,000'); return; }
    updateMutation.mutate({ id: service._id, update: { basePrice: value } });
  };
  const uploadImage = (service: ServiceItem, file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { toast.error('Only JPG, PNG or WEBP images are allowed.'); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error('Image must be 5 MB or smaller.'); return; }
    imageMutation.mutate({ id: service._id, file });
  };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-brand-navy">Provider Service Catalogue</h1>
        <p className="mt-1 text-sm text-slate-600">Admin controls the master image and homepage display price. Providers set their own rates for customer nearby results and booking.</p>
        <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-900"><strong>Image upload guide:</strong> 1200 × 800 px (3:2 ratio), JPG / PNG / WEBP, maximum 5 MB. Server optimizes and crops images for catalogue cards. Saved admin image is used across homepage, service catalogue and service detail views.</div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-slate-500">Provider services</p><p className="text-2xl font-bold">{services.length}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Active</p><p className="text-2xl font-bold text-green-700">{services.filter((s) => s.isActive).length}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Inactive</p><p className="text-2xl font-bold">{services.filter((s) => !s.isActive).length}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Images uploaded</p><p className="text-2xl font-bold">{services.filter((s) => !!s.image).length}</p></Card>
      </div>
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search service, category or slug" className="pl-10" /></div>
      {isLoading ? <p className="text-sm text-slate-500">Loading catalogue…</p> : (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b p-4"><h2 className="font-semibold">All provider services</h2><span className="text-sm text-slate-500">{visible.length} shown</span></div>
          <div className="divide-y">
            {visible.map((service) => (
              <div key={service._id} className="grid gap-3 p-4 lg:grid-cols-[112px_minmax(0,1fr)_150px_auto] lg:items-center">
                <div className="h-20 w-28 overflow-hidden rounded-xl bg-slate-100">{service.image ? <img src={service.image} alt={service.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-400"><ImageIcon className="h-7 w-7" /></div>}</div>
                <div className="min-w-0"><p className="font-semibold text-brand-navy">{service.name}</p><p className="text-xs text-slate-500">{service.category?.name || 'Uncategorised'} · {service.slug}</p><label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-orange-700 hover:text-orange-800"><Upload className="h-3.5 w-3.5" />{service.image ? 'Replace image' : 'Upload image'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { uploadImage(service, event.target.files?.[0]); event.currentTarget.value = ''; }} /></label></div>
                <div><label className="mb-1 block text-xs font-medium text-slate-500">Homepage display price</label><div className="flex items-center gap-2"><span className="text-sm text-slate-500">₹</span><Input aria-label={`Homepage display price for ${service.name}`} type="number" min="0" value={prices[service._id] ?? String(service.basePrice)} onChange={(event) => setPrices((old) => ({ ...old, [service._id]: event.target.value }))} /></div><Button className="mt-2 w-full" size="sm" variant="outline" disabled={updateMutation.isPending} onClick={() => savePrice(service)}>Save price</Button></div>
                <div className="flex items-center gap-2"><Button size="sm" variant={service.isActive ? 'outline' : 'primary'} disabled={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: service._id, update: { isActive: !service.isActive } })}>{service.isActive ? <><ToggleRight className="mr-1 h-4 w-4" /> Active</> : <><ToggleLeft className="mr-1 h-4 w-4" /> Inactive</>}</Button></div>
              </div>
            ))}
            {!visible.length && <p className="p-6 text-sm text-slate-500">No matching services.</p>}
          </div>
        </Card>
      )}
      {imageMutation.isPending && <p className="text-xs text-slate-500">Uploading and optimizing image…</p>}
    </div>
  );
}
