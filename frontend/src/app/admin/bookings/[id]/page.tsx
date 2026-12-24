'use client';

import { useParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
const TrackingMap = dynamic(() => import('@/components/maps/TrackingMap').then((mod) => mod.TrackingMap), { ssr: false });
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { getSocket } from '@/lib/socket';

export default function AdminBookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data: booking } = useQuery({
    queryKey: ['admin-booking', id],
    queryFn: async () => (await api.get(`/bookings/${id}`)).data.data,
    refetchInterval: 5000,
  });
  const generateSettlement = useMutation({
    mutationFn: async () => (await api.post(`/admin/settlements/booking/${id}/generate`)).data,
    onSuccess: (result) => {
      toast.success(result.alreadyExists ? 'Settlement ledger already exists.' : 'Settlement ledger generated.');
      queryClient.invalidateQueries({ queryKey: ['admin-settlements'] });
      queryClient.invalidateQueries({ queryKey: ['admin-settlements-summary'] });
    },
    onError: (error: unknown) => {
      const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast.error(message || 'Settlement is not eligible yet.');
    },
  });
  const { data: tracking } = useQuery({
    queryKey: ['admin-booking-tracking', id],
    queryFn: async () => (await api.get(`/bookings/${id}/tracking`)).data.data,
    enabled: Boolean(booking && ['upcoming', 'on_the_way', 'arrived', 'in_progress'].includes(booking.status)),
    refetchInterval: 5000,
  });

  useEffect(() => {
    const socket = getSocket();
    socket.connect();
    socket.emit('join:booking', id);
    const refresh = () => { queryClient.invalidateQueries({ queryKey: ['admin-booking', id] }); queryClient.invalidateQueries({ queryKey: ['admin-booking-tracking', id] }); };
    socket.on('booking:location', (payload: { bookingId: string; lat: number; lng: number; etaMinutes?: number }) => {
      if (payload.bookingId !== id) return;
      queryClient.setQueryData(['admin-booking-tracking', id], (old: Record<string, unknown> | undefined) => ({ ...(old || {}), providerLocation: { lat: payload.lat, lng: payload.lng }, etaMinutes: payload.etaMinutes }));
    });
    ['booking:accepted', 'booking:rejected', 'booking:started', 'booking:arrived', 'booking:work_started', 'booking:completed'].forEach((event) => socket.on(event, refresh));
    return () => { socket.off('booking:location'); ['booking:accepted', 'booking:started', 'booking:arrived', 'booking:work_started', 'booking:completed'].forEach((event) => socket.off(event, refresh)); };
  }, [id, queryClient]);

  if (!booking) return <div className="p-8">Loading booking audit…</div>;
  const center: [number, number] = [booking.address?.lat ?? 0, booking.address?.lng ?? 0];
  const providerPosition = tracking?.providerLocation
    ? [tracking.providerLocation.lat, tracking.providerLocation.lng] as [number, number]
    : undefined;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Booking #{booking.bookingId}</h1>
      <div className="flex flex-wrap items-center gap-3">
        <Badge status={booking.status}>{booking.status.replaceAll('_', ' ')}</Badge>
        <span className="text-sm">Payment: <strong>{booking.paymentStatus}</strong></span>
        <span className="text-sm">ETA: <strong>{tracking?.etaMinutes ?? '—'} min</strong></span>
        {['completed','paid'].includes(booking.status) && <button onClick={() => generateSettlement.mutate()} disabled={generateSettlement.isPending} className="rounded-lg bg-brand-navy px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{generateSettlement.isPending ? 'Checking...' : 'Generate Settlement'}</button>}
      </div>
      <Card className="grid gap-3 p-5 sm:grid-cols-2">
        <div><p className="text-xs text-slate-500">Customer</p><p>{booking.customer?.name} · {booking.customer?.phone}</p></div>
        <div><p className="text-xs text-slate-500">Provider</p><p>{booking.provider?.fullName || booking.provider?.shopName} · {booking.provider?.phone}</p></div>
        <div><p className="text-xs text-slate-500">Service</p><p>{booking.service?.name || booking.category}</p></div>
        <div><p className="text-xs text-slate-500">Scheduled</p><p>{new Date(booking.scheduledAt).toLocaleString('en-IN')}</p></div>
        <div><p className="text-xs text-slate-500">Customer location</p><p>{booking.address?.lat}, {booking.address?.lng}</p></div>
        <div><p className="text-xs text-slate-500">Amount / payment</p><p>₹{booking.estimatedAmount} · {booking.paymentStatus}</p></div>
      </Card>
      {booking.address?.lat != null && booking.address?.lng != null && ['upcoming', 'on_the_way', 'arrived', 'in_progress'].includes(booking.status) && (
        <TrackingMap center={center} providerPosition={providerPosition} etaMinutes={tracking?.etaMinutes} status={booking.status} height="480px" />
      )}
      <Card className="p-5">
        <h2 className="mb-3 font-semibold">Booking Timeline</h2>
        <div className="space-y-2">{(booking.timeline || []).map((item: { status: string; note: string; at: string }, index: number) => (
          <div key={index} className="border-l-2 border-orange-300 pl-3">
            <p className="font-medium">{item.status.replaceAll('_', ' ')}</p>
            <p className="text-sm text-slate-600">{item.note}</p>
            <p className="text-xs text-slate-400">{new Date(item.at).toLocaleString('en-IN')}</p>
          </div>
        ))}</div>
      </Card>
      {booking.workPhotos?.length > 0 && <Card className="p-5"><h2 className="mb-3 font-semibold">Work Proof</h2><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{booking.workPhotos.map((url: string) => <a href={url} target="_blank" rel="noreferrer" key={url}><img src={url} alt="Work proof" className="h-36 w-full rounded-lg object-cover" /></a>)}</div></Card>}
      {booking.customerReview && <Card className="p-5"><h2 className="font-semibold">Customer Review · {booking.customerRating}/5</h2><p className="mt-2 text-sm">{booking.customerReview}</p></Card>}
    </div>
  );
}
