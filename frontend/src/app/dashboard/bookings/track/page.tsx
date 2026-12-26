'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import dynamic from 'next/dynamic';
const TrackingMap = dynamic(() => import('@/components/maps/TrackingMap').then((mod) => mod.TrackingMap), { ssr: false });
import { Badge } from '@/components/ui/Badge';
import api from '@/lib/api';

function TrackContent() {
  const params = useSearchParams();
  const id = params.get('id');

  const { data: tracking, isLoading } = useQuery({
    queryKey: ['booking-tracking', id],
    queryFn: async () => {
      const res = await api.get(`/bookings/${id}/tracking`);
      return res.data.data;
    },
    enabled: Boolean(id),
    refetchInterval: 5000,
  });

  if (!id) return <p className="text-sm text-slate-500">Booking ID missing.</p>;
  if (isLoading) return <p className="text-sm text-slate-500">Loading live tracking...</p>;

  const hasCustomerLocation = tracking?.address?.lat != null
    && tracking?.address?.lng != null
    && Number.isFinite(Number(tracking.address.lat))
    && Number.isFinite(Number(tracking.address.lng));
  const customerCenter = hasCustomerLocation
    ? [Number(tracking.address.lat), Number(tracking.address.lng)] as [number, number]
    : null;
  const hasProviderLocation = tracking?.providerLocation?.lat != null
    && tracking?.providerLocation?.lng != null
    && Number.isFinite(Number(tracking.providerLocation.lat))
    && Number.isFinite(Number(tracking.providerLocation.lng));
  const providerPos = hasProviderLocation
    ? [Number(tracking.providerLocation.lat), Number(tracking.providerLocation.lng)] as [number, number]
    : undefined;

  return (
    <Card className="p-4">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="font-semibold">Booking #{tracking?.bookingId}</p>
          <p className="text-sm text-slate-500">{tracking?.provider?.shopName || tracking?.provider?.fullName}</p>
        </div>
        <Badge status={tracking?.status || 'pending'}>{tracking?.status || 'pending'}</Badge>
      </div>
      {customerCenter ? (
        <TrackingMap center={customerCenter} providerPosition={providerPos} providerProfilePicture={tracking?.provider?.profilePicture} providerName={tracking?.provider?.shopName || tracking?.provider?.fullName} etaMinutes={tracking?.locationFresh ? tracking?.etaMinutes : undefined} status={tracking?.status} locationFresh={Boolean(tracking?.locationFresh)} height="450px" />
      ) : (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Customer location is not available for this booking yet. Please update the service address before using the map.</p>
      )}
      <p className="mt-4 text-center text-sm text-slate-500">
        {tracking?.status === 'arrived' ? '✓ Provider Arrived' : providerPos ? `Live GPS · ETA ${tracking?.etaMinutes ?? '—'} min · updating every few seconds` : 'Waiting for a fresh provider GPS update...'}
      </p>
    </Card>
  );
}

export default function TrackBookingPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-brand-navy">Live Booking Tracking</h1>
        <p className="text-slate-500">Track your provider in real-time on OpenStreetMap</p>
      </div>
      <Suspense fallback={<p>Loading...</p>}>
        <TrackContent />
      </Suspense>
    </div>
  );
}
