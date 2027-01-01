'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { MapPin, Plus, Trash2, Star, LocateFixed, SearchCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import { BRAND } from '@/lib/constants';

type Position = [number, number];
type SavedAddress = {
  _id: string;
  label: string;
  line1: string;
  city: string;
  pincode: string;
  isDefault: boolean;
  lat?: number;
  lng?: number;
};

const AddressPinPicker = dynamic(() => import('@/components/maps/AddressPinPicker'), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />,
});

const emptyAddress = () => ({
  label: 'Home',
  line1: '',
  city: BRAND.defaultCity,
  pincode: '',
});

export default function AddressesPage() {
  const qc = useQueryClient();
  const { data: addresses, isLoading } = useQuery({
    queryKey: ['my-addresses'],
    queryFn: async () => {
      const res = await api.get('/users/addresses');
      return (res.data.data || []) as SavedAddress[];
    },
  });

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyAddress);
  const [pin, setPin] = useState<Position | null>(null);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [availability, setAvailability] = useState<{ count: number; checked: boolean } | null>(null);

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Location is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPin([position.coords.latitude, position.coords.longitude]);
        setAvailability(null);
        toast.success('Map pin placed. Tap the map to adjust it.');
      },
      () => toast.error('Location permission was not granted. You can still save the written address.'),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  };

  const checkAvailability = async () => {
    if (!pin) {
      toast.error('Place a map pin first.');
      return;
    }
    setCheckingAvailability(true);
    try {
      const res = await api.get('/providers/nearby', { params: { lat: pin[0], lng: pin[1] } });
      const count = Number(res.data?.count ?? res.data?.data?.length ?? 0);
      setAvailability({ count, checked: true });
    } catch (error: unknown) {
      const apiError = error as { response?: { data?: { message?: string } } };
      toast.error(apiError.response?.data?.message || 'Nearby availability could not be checked right now.');
    } finally {
      setCheckingAvailability(false);
    }
  };

  const addAddress = async () => {
    if (!form.line1.trim()) return toast.error('Enter address');
    try {
      const payload = {
        ...form,
        ...(pin ? { lat: pin[0], lng: pin[1] } : {}),
      };
      await api.post('/users/addresses', payload);
      toast.success('Address added');
      setShowForm(false);
      setForm(emptyAddress());
      setPin(null);
      setAvailability(null);
      qc.invalidateQueries({ queryKey: ['my-addresses'] });
    } catch {
      toast.error('Could not add address');
    }
  };

  const removeAddress = async (id: string) => {
    try {
      await api.delete(`/users/addresses/${id}`);
      toast.success('Address removed');
      qc.invalidateQueries({ queryKey: ['my-addresses'] });
    } catch {
      toast.error('Could not remove address');
    }
  };

  const setDefault = async (id: string) => {
    try {
      await api.patch(`/users/addresses/${id}/default`);
      toast.success('Default address updated');
      qc.invalidateQueries({ queryKey: ['my-addresses'] });
    } catch {
      toast.error('Could not update default');
    }
  };

  const applySavedAddress = (address: SavedAddress) => {
    setForm({
      label: address.label || 'Home',
      line1: address.line1 || '',
      city: address.city || BRAND.defaultCity,
      pincode: address.pincode || '',
    });
    setPin(
      Number.isFinite(address.lat) && Number.isFinite(address.lng)
        ? [Number(address.lat), Number(address.lng)]
        : null,
    );
    setAvailability(null);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <PageHeader title="My Addresses" description="Saved locations for faster booking" />
        <Button size="sm" onClick={() => setShowForm(!showForm)}><Plus className="h-4 w-4" /> Add</Button>
      </div>

      {showForm && (
        <Card className="space-y-4 p-5">
          {addresses?.length ? (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Use a saved address</p>
              <div className="flex flex-wrap gap-2">
                {addresses.map((address) => (
                  <button
                    key={address._id}
                    type="button"
                    onClick={() => applySavedAddress(address)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-orange-300 hover:bg-orange-50"
                  >
                    <MapPin className="mr-1 inline h-3.5 w-3.5" />{address.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <Input placeholder="Label (Home/Office)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <Input placeholder="Full address" value={form.line1} onChange={(e) => setForm({ ...form, line1: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="City or area" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <Input placeholder="Pincode" value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Pin your service location</h3>
              <p className="mt-1 text-xs text-slate-500">Use GPS, then tap the map to fine-tune the pin.</p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={useCurrentLocation}>
              <LocateFixed className="h-4 w-4" /> Use my location
            </Button>
          </div>

          {pin ? (
            <>
              <AddressPinPicker position={pin} onChange={(position) => { setPin(position); setAvailability(null); }} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500">Pin: {pin[0].toFixed(5)}, {pin[1].toFixed(5)}</p>
                <Button type="button" size="sm" variant="outline" disabled={checkingAvailability} onClick={checkAvailability}>
                  <SearchCheck className="h-4 w-4" />{checkingAvailability ? 'Checking…' : 'Check nearby providers'}
                </Button>
              </div>
              {availability?.checked && (
                <p role="status" className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                  {availability.count > 0
                    ? `${availability.count} eligible provider(s) currently found nearby. Exact service and time-slot availability is confirmed during booking.`
                    : 'No eligible providers are showing nearby right now. You can still save this address; availability may change.'}
                </p>
              )}
            </>
          ) : (
            <div className="flex min-h-24 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-sm text-slate-500">
              Add the written address now, or use your location to place a precise map pin.
            </div>
          )}
          <Button onClick={addAddress}>Save Address</Button>
        </Card>
      )}

      {isLoading ? <Skeleton className="h-24" /> : (
        (addresses || []).map((a) => (
          <Card key={a._id} className="flex items-start gap-4 p-5">
            <MapPin className="h-6 w-6 shrink-0 text-brand-orange" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="font-semibold">{a.label}</p>
                {a.isDefault && <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">Default</span>}
              </div>
              <p className="text-sm text-slate-600">{a.line1}, {a.city} - {a.pincode}</p>
              {a.lat != null && a.lng != null && <p className="mt-1 text-xs text-slate-400">Map pin saved</p>}
            </div>
            <div className="flex gap-2">
              {!a.isDefault && (
                <button type="button" onClick={() => setDefault(a._id)} title="Set as default" aria-label={`Set ${a.label} as default address`}>
                  <Star className="h-4 w-4 text-slate-400 hover:text-brand-orange" />
                </button>
              )}
              <button type="button" onClick={() => removeAddress(a._id)} title="Remove" aria-label={`Remove ${a.label} address`}>
                <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-500" />
              </button>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
