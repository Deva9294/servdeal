'use client';

import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import api from '@/lib/api';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { MapPin, ChevronDown, ChevronUp, Search } from 'lucide-react';

interface ServiceItem {
  _id: string;
  name: string;
  slug: string;
  icon: string;
  color?: string;
  basePrice: number;
  description: string;
}

interface ServiceCategory {
  _id: string;
  name: string;
  slug: string;
  icon: string;
  services: ServiceItem[];
}

interface ProviderProfile {
  services: ServiceItem[];
  serviceRadiusKm?: number;
  travelRatePerKm?: number;
  labourCharge?: number;
  servicePricing?: { service: string; serviceFee: number; labourCharge: number }[];
  currentLocation?: { coordinates: [number, number] };
  city?: string;
  shopLocationVerificationStatus?: 'pending' | 'verified' | 'rejected';
  shopLocationChangeRequest?: { status?: string };
}

export default function ProviderServicesPage() {
  const qc = useQueryClient();
  const [radius, setRadius] = useState('10');
  const [travelRate, setTravelRate] = useState('0');
  const [labourCharge, setLabourCharge] = useState('0');
  const [servicePricing, setServicePricing] = useState<Record<string, { serviceFee: string; labourCharge: string }>>({});
  const [locLoading, setLocLoading] = useState(false);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState('');

  const { data: categoriesData, isLoading: loadingCats } = useQuery({
    queryKey: ['services-by-category'],
    queryFn: async () => {
      const res = await api.get('/services/by-category');
      return (res.data.data || []) as ServiceCategory[];
    },
  });

  const { data: profile, isLoading: loadingProfile } = useQuery({
    queryKey: ['provider-profile'],
    queryFn: async () => {
      const res = await api.get('/providers/me');
      return res.data.data as ProviderProfile;
    },
  });

  const allCatalogueServices = (categoriesData || []).flatMap((cat) => cat.services);
  const visibleCategories = (categoriesData || []).map((cat) => ({
    ...cat,
    services: cat.services.filter((service) => `${service.name} ${service.description || ''}`.toLowerCase().includes(searchTerm.trim().toLowerCase())),
  })).filter((cat) => cat.services.length > 0);
  const myServiceIds = new Set((profile?.services || []).map((s) => s._id));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(myServiceIds);

  useEffect(() => {
    if (!profile) return;
    setSelectedIds(new Set((profile.services || []).map((service) => service._id)));
    setRadius(String(Math.min(20, Math.max(1, Number(profile.serviceRadiusKm) || 20))));
    setTravelRate(String(profile.travelRatePerKm ?? 0));
    setLabourCharge(String(profile.labourCharge ?? 0));
    setServicePricing(Object.fromEntries((profile.servicePricing || []).map((item) => [String(item.service), { serviceFee: String(item.serviceFee ?? 0), labourCharge: String(item.labourCharge ?? 0) }])));
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: async (data: { services: string[]; serviceRadiusKm?: number; travelRatePerKm?: number; labourCharge?: number; servicePricing?: { serviceId: string; serviceFee: number; labourCharge: number }[]; location?: { lat: number; lng: number } }) => {
      const res = await api.patch('/providers/me', data);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('Services saved successfully');
      qc.invalidateQueries({ queryKey: ['provider-profile'] });
      qc.invalidateQueries({ queryKey: ['provider-bookings'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e?.response?.data?.message || 'Failed to save services');
    },
  });

  const toggleService = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleCategory = (catId: string) => {
    setExpandedCats((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const handleSave = () => {
    const travel = Number(travelRate);
    const labour = Number(labourCharge);
    const serviceRadius = Number(radius);
    if (!Number.isFinite(travel) || travel < 0 || travel > 1000) { toast.error('Travel charge ₹0–₹1,000 per km ke beech set karein.'); return; }
    if (!Number.isFinite(labour) || labour < 0 || labour > 100000) { toast.error('Labour charge ₹0–₹1,00,000 ke beech set karein.'); return; }
    if (!Number.isFinite(serviceRadius) || serviceRadius < 1 || serviceRadius > 20) { toast.error('Service radius 1–20 km ke beech set karein.'); return; }
    if (selectedIds.size === 0) { toast.error('Kam se kam ek service select karein.'); return; }
    const allServices = (categoriesData || []).flatMap((cat) => cat.services);
    for (const serviceId of selectedIds) {
      const catalogueItem = allServices.find((item) => item._id === serviceId);
      const fee = Number(servicePricing[serviceId]?.serviceFee ?? catalogueItem?.basePrice ?? 0);
      const serviceLabour = Number(servicePricing[serviceId]?.labourCharge ?? labour);
      if (!catalogueItem || !Number.isFinite(fee) || fee < 0 || fee > 100000) {
        toast.error('Har selected service ka valid service fee ₹0–₹1,00,000 set karein.');
        return;
      }
      if (!Number.isFinite(serviceLabour) || serviceLabour < 0 || serviceLabour > 100000) {
        toast.error('Har selected service ka valid labour charge ₹0–₹1,00,000 set karein.');
        return;
      }
    }
    const slugs: string[] = [];
    for (const svc of allServices) {
      if (selectedIds.has(svc._id)) slugs.push(svc.slug);
    }
    saveMutation.mutate({
      services: slugs,
      serviceRadiusKm: serviceRadius,
      travelRatePerKm: travel,
      labourCharge: labour,
      servicePricing: Array.from(selectedIds).map((serviceId) => ({ serviceId, serviceFee: Number(servicePricing[serviceId]?.serviceFee ?? (allServices.find((s) => s._id === serviceId)?.basePrice ?? 0)), labourCharge: Number(servicePricing[serviceId]?.labourCharge ?? labour) })),
    });
  };

  const captureLocation = () => {
    if (profile?.shopLocationVerificationStatus !== 'verified') {
      toast.error('Initial shop GPS pin must be approved by admin first.');
      return;
    }
    if (profile?.shopLocationChangeRequest?.status === 'pending') {
      toast.error('A location change request is already pending admin review.');
      return;
    }
    setLocLoading(true);
    if (!navigator.geolocation) {
      toast.error('Geolocation not supported');
      setLocLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { data } = await api.patch('/providers/shop-location-change-request', {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          toast.success(data.message || 'Location change request sent for admin approval.');
          qc.invalidateQueries({ queryKey: ['provider-profile'] });
        } catch (error) {
          const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
          toast.error(message || 'Could not submit location change request.');
        } finally {
          setLocLoading(false);
        }
      },
      () => {
        toast.error('Could not get location');
        setLocLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const isLoading = loadingCats || loadingProfile;

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl bg-[#0B1F4D] p-5 text-white shadow-lg sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-orange-300">Provider workspace</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">My Services</h1><p className="mt-2 max-w-xl text-sm text-white/75">Choose every service you are qualified to provide. Customers can discover you only for the services you select.</p></div>
          <div className="rounded-xl bg-white/10 px-4 py-3 text-right"><p className="text-2xl font-bold text-orange-300">{allCatalogueServices.length}+</p><p className="text-xs text-white/70">Available services</p></div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
          <p className="text-sm text-white/80">Selected: <strong className="text-white">{selectedIds.size}</strong> services</p>
          <Button onClick={handleSave} disabled={saveMutation.isPending || isLoading}>
          {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>

      {isLoading && <p className="text-sm text-slate-500">Loading services...</p>}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search all services — e.g. electrician, AC repair, plumbing..." className="h-12 rounded-xl border-slate-200 bg-white pl-10" />
      </div>

      <div className="space-y-4">
        {visibleCategories.map((cat) => (
          <div key={cat._id} className="rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => toggleCategory(cat._id)}
              className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 text-left"
            >
              <div className="flex items-center gap-2">
                <ServiceIcon name={cat.icon} className="bg-brand-navy text-white" />
                <span className="font-semibold text-brand-navy">{cat.name}</span>
                <span className="text-xs text-slate-500">({cat.services.length})</span>
              </div>
              <span className="mr-3 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-800">{cat.services.filter((s) => selectedIds.has(s._id)).length}/{cat.services.length} selected</span>
              {expandedCats[cat._id] || Boolean(searchTerm.trim()) ? (
                <ChevronUp className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              )}
            </button>
            {(expandedCats[cat._id] || Boolean(searchTerm.trim())) && (
              <div className="p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {cat.services.map((s) => {
                  const active = selectedIds.has(s._id);
                  return (
                    <Card
                      key={s._id}
                      className={`p-4 cursor-pointer transition hover:shadow-md ${active ? 'border-green-500 bg-green-50' : 'border-slate-200'}`}
                    >
                      <div className="flex items-center justify-between" onClick={() => toggleService(s._id)}>
                        <div className="flex items-center gap-3">
                          <ServiceIcon name={s.icon} className={s.color || 'bg-orange-100 text-brand-orange'} />
                          <div>
                            <span className="font-medium text-sm">{s.name}</span>
                            <p className="text-xs text-slate-500">Catalogue base ₹{s.basePrice}</p>
                          </div>
                        </div>
                        <label className="relative inline-flex cursor-pointer" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleService(s._id)}
                            className="sr-only peer"
                          />
                          <div className={`h-6 w-11 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-5 ${active ? 'bg-green-500' : 'bg-slate-200'}`} />
                        </label>
                      </div>
                      {active && <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3" onClick={(e) => e.stopPropagation()}>
                        <label className="text-xs font-medium text-slate-600">Service fee (₹)<Input type="number" min={0} max={100000} step="1" value={servicePricing[s._id]?.serviceFee ?? String(s.basePrice)} onChange={(e) => setServicePricing((prev) => ({ ...prev, [s._id]: { serviceFee: e.target.value, labourCharge: prev[s._id]?.labourCharge ?? labourCharge } }))} /></label>
                        <label className="text-xs font-medium text-slate-600">Labour charge (₹)<Input type="number" min={0} max={100000} step="1" value={servicePricing[s._id]?.labourCharge ?? labourCharge} onChange={(e) => setServicePricing((prev) => ({ ...prev, [s._id]: { serviceFee: prev[s._id]?.serviceFee ?? String(s.basePrice), labourCharge: e.target.value } }))} /></label>
                      </div>}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
      {!isLoading && visibleCategories.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No matching service found. Try another search.</p>}

      <Card className="p-5 space-y-4">
        <h3 className="font-semibold text-brand-navy">Travel & Labour Charges</h3>
        <p className="text-xs text-slate-500">Apna travel rate aur labour charge yahan set karein. Customer ko nearby provider select karte waqt isi provider ke charges dikhaye jayenge. Travel charge actual distance ke hisaab se calculate hoga.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-sm font-medium">Travel charge (₹ per km)</label>
            <Input type="number" min={0} max={1000} step="0.5" value={travelRate} onChange={(e) => setTravelRate(e.target.value)} />
          </div>
          <div>
            <label className="text-sm font-medium">Labour charge (₹ per job)</label>
            <Input type="number" min={0} max={100000} step="1" value={labourCharge} onChange={(e) => setLabourCharge(e.target.value)} />
          </div>
        </div>
        <p className="text-xs text-slate-500">Travel rate ₹/km aur labour ₹/job mein save hota hai. Booking ke samay customer ko final amount aur charge breakup dikhaya jayega.</p>
      </Card>

      <Card className="p-5 space-y-4">
        <h3 className="font-semibold text-brand-navy">Service Area Settings</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-sm font-medium">Service Radius (km)</label>
            <Input
              type="number"
              value={radius}
              onChange={(e) => setRadius(e.target.value)}
              min={1}
              max={20}
            />
            <p className="text-xs text-slate-500 mt-1">Customers within this radius will see you</p>
          </div>
          <div>
            <label className="text-sm font-medium">Current Location</label>
            <div className="flex items-center gap-2 mt-1">
              <Button variant="outline" size="sm" onClick={captureLocation} disabled={locLoading || profile?.shopLocationVerificationStatus !== 'verified' || profile?.shopLocationChangeRequest?.status === 'pending'}>
                <MapPin className="h-4 w-4 mr-1" />
                {locLoading ? 'Submitting...' : profile?.shopLocationChangeRequest?.status === 'pending' ? 'Awaiting Approval' : 'Request Pin Change'}
              </Button>
              {profile?.currentLocation && (
                <span className="text-xs text-green-600">
                  {profile.currentLocation.coordinates[1].toFixed(4)}, {profile.currentLocation.coordinates[0].toFixed(4)}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">New shop pin admin approval ke baad hi active hoga. Current approved pin tab tak unchanged rahega.</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
