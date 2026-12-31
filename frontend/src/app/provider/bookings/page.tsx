'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { playServDealSound } from '@/lib/notificationSound';

const TrackingMap = dynamic(() => import('@/components/maps/TrackingMap').then((mod) => mod.TrackingMap), { ssr: false });

interface Booking {
  _id: string;
  bookingId: string;
  service?: { name: string };
  customer?: { name: string; phone: string };
  status: string;
  scheduledAt: string;
  estimatedAmount: number;
  paymentStatus?: string;
  advancePaymentStatus?: string;
  paymentMethod?: string;
  finalPaymentStatus?: string;
  advanceAmount?: number;
  finalAmount?: number;
  address?: { line1?: string; city?: string; lat?: number; lng?: number };
  providerLocation?: { lat?: number; lng?: number; updatedAt?: string };
  workPhotos?: string[];
  etaMinutes?: number;
}

export default function ProviderBookingsPage() {
  const qc = useQueryClient();
  const locationWatchRef = useRef<number | null>(null);
  const [activeTrackingId, setActiveTrackingId] = useState<string | null>(null);
  const [uploadingPhotoId, setUploadingPhotoId] = useState<string | null>(null);
  const [bookingOtps, setBookingOtps] = useState<Record<string, { start: string; completion: string }>>({});
  const setBookingOtp = (id: string, kind: 'start' | 'completion', value: string) => setBookingOtps((current) => ({ ...current, [id]: { start: current[id]?.start || '', completion: current[id]?.completion || '', [kind]: value.replace(/\D/g, '').slice(0, 6) } }));

  const { data: bookings, isLoading } = useQuery({
    queryKey: ['provider-bookings'],
    queryFn: async () => {
      const res = await api.get('/bookings/provider', { params: { _refresh: Date.now() }, headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } });
      return res.data.data as Booking[];
    },
    refetchInterval: 5000,
  });

  const stopTracking = useCallback(() => {
    if (locationWatchRef.current != null) {
      navigator.geolocation.clearWatch(locationWatchRef.current);
      locationWatchRef.current = null;
    }
    setActiveTrackingId(null);
  }, []);

  const startLocationTracking = useCallback((bookingId: string) => {
    if (!navigator.geolocation) return;
    stopTracking();
    setActiveTrackingId(bookingId);
    locationWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        api.patch(`/bookings/${bookingId}/location`, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }).catch(() => undefined);
      },
      () => toast.error('Could not share live location'),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
  }, [stopTracking]);

  useEffect(() => () => {
    if (locationWatchRef.current != null) navigator.geolocation.clearWatch(locationWatchRef.current);
  }, []);

  useEffect(() => {
    const active = (bookings || []).find((item) => item.status === 'on_the_way');
    if (active && activeTrackingId !== active._id) startLocationTracking(active._id);
    if (!active && activeTrackingId) stopTracking();
  }, [bookings, activeTrackingId, startLocationTracking, stopTracking]);

  const acceptMutation = useMutation({
    mutationFn: (id: string) => api.post(`/bookings/${id}/accept`),
    onSuccess: () => {
      playServDealSound('booking_accepted');
      toast.success('Booking accepted');
      qc.invalidateQueries({ queryKey: ['provider-bookings'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e?.response?.data?.message || 'Failed to accept');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => api.post(`/bookings/${id}/reject`),
    onSuccess: () => {
      toast.success('Booking rejected');
      qc.invalidateQueries({ queryKey: ['provider-bookings'] });
    },
  });

  const startMutation = useMutation({
    mutationFn: (id: string) =>
      new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            try {
              const res = await api.post(`/bookings/${id}/start`, {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
              });
              resolve(res);
            } catch (err) {
              reject(err);
            }
          },
          () => reject(new Error('Enable GPS to start job')),
          { enableHighAccuracy: true }
        );
      }),
    onSuccess: (_res, id) => {
      playServDealSound('on_the_way');
      toast.success('Provider is on the way. Customer can track your live location.');
      startLocationTracking(String(id));
      qc.invalidateQueries({ queryKey: ['provider-bookings'] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to start job';
      toast.error(msg);
    },
  });

  const arrivedMutation = useMutation({
    mutationFn: (id: string) => api.post(`/bookings/${id}/arrived`),
    onSuccess: () => { playServDealSound('arrived'); toast.success('Arrival confirmed'); qc.invalidateQueries({ queryKey: ['provider-bookings'] }); },
    onError: () => toast.error('Could not update arrival status'),
  });

  const workStartMutation = useMutation({
    mutationFn: ({ id, otp }: { id: string; otp: string }) => api.post(`/bookings/${id}/work/start`, { otp }),
    onSuccess: () => { toast.success('Work started'); qc.invalidateQueries({ queryKey: ['provider-bookings'] }); },
    onError: () => toast.error('Could not start work'),
  });

  const uploadWorkPhoto = async (bookingId: string, file?: File) => {
    if (!file) return;
    const form = new FormData();
    form.append('photo', file);
    setUploadingPhotoId(bookingId);
    try {
      await api.post(`/bookings/${bookingId}/work-photos`, form);
      toast.success('Work photo uploaded');
      qc.invalidateQueries({ queryKey: ['provider-bookings'] });
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e?.response?.data?.message || 'Photo upload failed');
    } finally {
      setUploadingPhotoId(null);
    }
  };

  const completeMutation = useMutation({
    mutationFn: ({ id, otp }: { id: string; otp: string }) => api.post(`/bookings/${id}/complete`, { otp, providerNotes: '' }),
    onSuccess: (_res, id) => {
      playServDealSound('completed');
      toast.success('Service marked complete');
      if (activeTrackingId === id.id) stopTracking();
      qc.invalidateQueries({ queryKey: ['provider-bookings'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e?.response?.data?.message || 'Failed to complete');
    },
  });

  const cashPaymentMutation = useMutation({
    mutationFn: (id: string) => api.post(`/bookings/${id}/cash-payment/received`),
    onSuccess: () => {
      toast.success('Cash balance receipt confirmed');
      qc.invalidateQueries({ queryKey: ['provider-bookings'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e?.response?.data?.message || 'Could not confirm cash receipt');
    },
  });

  const bookingList = bookings || [];
  const paidBookings = bookingList.filter((b) => b.paymentStatus === 'paid' || b.advancePaymentStatus === 'paid').length;
  const newRequests = bookingList.filter((b) => b.status === 'pending').length;
  const activeJobs = bookingList.filter((b) => ['upcoming', 'on_the_way', 'arrived', 'in_progress'].includes(b.status)).length;

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-r from-[#0b1f4d] to-[#173b78] p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-300">ServDeal Partner</p>
            <h1 className="mt-1 text-2xl font-bold">Booking Command Center</h1>
            <p className="mt-1 text-sm text-blue-100">New requests, paid advances and active jobs — updated automatically.</p>
          </div>
          <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold">Auto refresh · 5 sec</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-orange-100 bg-orange-50 p-4"><p className="text-xs font-medium text-orange-700">New requests</p><p className="mt-1 text-2xl font-bold text-brand-navy">{newRequests}</p></div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4"><p className="text-xs font-medium text-emerald-700">Paid bookings</p><p className="mt-1 text-2xl font-bold text-brand-navy">{paidBookings}</p></div>
        <div className="rounded-xl border border-blue-100 bg-blue-50 p-4"><p className="text-xs font-medium text-blue-700">Active jobs</p><p className="mt-1 text-2xl font-bold text-brand-navy">{activeJobs}</p></div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-medium text-slate-600">All bookings</p><p className="mt-1 text-2xl font-bold text-brand-navy">{bookingList.length}</p></div>
      </div>
      {isLoading && <p className="text-sm text-slate-500">Loading...</p>}
      {!isLoading && !bookings?.length && <p className="text-sm text-slate-500">No bookings yet.</p>}
      <div className="space-y-3">
        {(bookings || []).map((b) => (
          <Card key={b._id} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex-1 min-w-[200px]">
              <p className="font-semibold">{b.service?.name || 'Service'}</p>
              <p className="text-sm text-slate-500">
                #{b.bookingId} · {b.customer?.name || 'Customer'} · {b.customer?.phone || ''}
              </p>
              <p className="text-xs text-slate-400">{new Date(b.scheduledAt).toLocaleString('en-IN')}</p>
              <p className="text-xs text-slate-400">{b.address?.line1}, {b.address?.city}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge status={b.status}>{b.status.replace(/_/g, ' ')}</Badge>
              {(b.paymentStatus === 'paid' || b.advancePaymentStatus === 'paid') ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"><span aria-hidden="true">✓</span> Customer payment received</span>
              ) : (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Payment not confirmed</span>
              )}
            </div>
            {b.address?.lat != null && b.address?.lng != null && ['upcoming', 'on_the_way', 'arrived', 'in_progress'].includes(b.status) && (
              <div className="w-full"><TrackingMap center={[b.address.lat, b.address.lng]} providerPosition={b.providerLocation?.lat != null && b.providerLocation?.lng != null ? [b.providerLocation.lat, b.providerLocation.lng] : undefined} etaMinutes={b.etaMinutes} status={b.status} locationFresh={Boolean(b.providerLocation?.updatedAt && Number.isFinite(Date.parse(b.providerLocation.updatedAt)) && Date.now() - Date.parse(b.providerLocation.updatedAt) <= 45000)} height="260px" /></div>
            )}
            <p className="font-bold">{formatCurrency(b.estimatedAmount)}</p>
            <div className="flex flex-wrap gap-2 items-center">
              {b.status === 'pending' && (
                <>
                  <Button size="sm" onClick={() => acceptMutation.mutate(b._id)} disabled={acceptMutation.isPending}>
                    Accept
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => rejectMutation.mutate(b._id)}>
                    Reject
                  </Button>
                </>
              )}
              {b.status === 'upcoming' && (
                <Button size="sm" onClick={() => startMutation.mutate(b._id)} disabled={startMutation.isPending}>
                  Start & Go to Customer
                </Button>
              )}
              {b.status === 'on_the_way' && <Button size="sm" onClick={() => arrivedMutation.mutate(b._id)} disabled={arrivedMutation.isPending}>Mark Arrived</Button>}
              {b.status === 'arrived' && (
                <div className="flex w-full flex-wrap items-center gap-2">
                  <label className="text-xs text-slate-600">Customer start OTP
                    <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={bookingOtps[b._id]?.start || ''} onChange={(e) => setBookingOtp(b._id, 'start', e.target.value)} placeholder="6-digit OTP" className="mt-1 block w-36 rounded-lg border px-3 py-2 text-sm" />
                  </label>
                  <Button size="sm" onClick={() => workStartMutation.mutate({ id: b._id, otp: bookingOtps[b._id]?.start || '' })} disabled={workStartMutation.isPending || (bookingOtps[b._id]?.start || '').length !== 6}>Verify OTP & Start Work</Button>
                </div>
              )}
              {b.status === 'in_progress' && (
                <>
                  <span className="text-xs text-green-600">Live location sharing</span>
                  <label className="block w-full text-xs text-slate-600">Upload work photo (JPG/PNG/WEBP, max 8 MB)<input type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full text-xs" disabled={uploadingPhotoId === b._id} onChange={(e) => uploadWorkPhoto(b._id, e.target.files?.[0])} /></label>
                  <span className="text-xs text-slate-500">{b.workPhotos?.length || 0}/10 photos uploaded</span>
                  <label className="block w-full text-xs text-slate-600">Customer completion OTP
                    <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={bookingOtps[b._id]?.completion || ''} onChange={(e) => setBookingOtp(b._id, 'completion', e.target.value)} placeholder="6-digit OTP" className="mt-1 block w-36 rounded-lg border px-3 py-2 text-sm" />
                  </label>
                  <Button size="sm" onClick={() => completeMutation.mutate({ id: b._id, otp: bookingOtps[b._id]?.completion || '' })} disabled={completeMutation.isPending || !(b.workPhotos?.length) || (bookingOtps[b._id]?.completion || '').length !== 6}>
                    Verify OTP & Complete
                  </Button>
                </>
              )}
              {b.status === 'completed' && b.paymentMethod === 'cod' && b.finalPaymentStatus !== 'paid' && Number(b.finalAmount ?? b.estimatedAmount ?? 0) > Number(b.advanceAmount || 0) && (
                <Button size="sm" onClick={() => cashPaymentMutation.mutate(b._id)} disabled={cashPaymentMutation.isPending}>
                  Confirm cash received
                </Button>
              )}
              {b.status === 'completed' && b.finalPaymentStatus === 'paid' && (
                <span className="text-xs font-medium text-green-700">Final balance settled</span>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
