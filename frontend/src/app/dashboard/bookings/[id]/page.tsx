'use client';

import { useParams } from 'next/navigation';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
const TrackingMap = dynamic(() => import('@/components/maps/TrackingMap').then((mod) => mod.TrackingMap), { ssr: false });
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { payWithPayU } from '@/lib/payu';
import { getSocket } from '@/lib/socket';
import { CheckCircle, Circle } from 'lucide-react';

const timeline = [
  { status: 'pending', label: 'Booking Placed' },
  { status: 'upcoming', label: 'Provider Accepted' },
  { status: 'on_the_way', label: 'Provider On The Way' },
  { status: 'arrived', label: 'Provider Arrived' },
  { status: 'in_progress', label: 'Work In Progress' },
  { status: 'completed', label: 'Service Completed' },
];

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [otpRequesting, setOtpRequesting] = useState<'start' | 'completion' | null>(null);
  const [otpNotice, setOtpNotice] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const { data: booking, isLoading } = useQuery({
    queryKey: ['booking', id],
    queryFn: async () => {
      const res = await api.get(`/bookings/${id}`);
      return res.data.data;
    },
    refetchInterval: 15000,
  });

  const { data: tracking } = useQuery({
    queryKey: ['booking-tracking', id],
    queryFn: async () => {
      const res = await api.get(`/bookings/${id}/tracking`);
      return res.data.data;
    },
    enabled: Boolean(booking && ['upcoming', 'on_the_way', 'arrived', 'in_progress'].includes(booking.status)),
    refetchInterval: 5000,
  });

  useEffect(() => {
    const socket = getSocket();
    socket.connect();
    socket.emit('join:booking', id);
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ['booking', id] });
      queryClient.invalidateQueries({ queryKey: ['booking-tracking', id] });
    };
    socket.on('booking:location', (payload: { bookingId: string; lat: number; lng: number; etaMinutes?: number; updatedAt?: string }) => {
      if (payload.bookingId !== id) return;
      queryClient.setQueryData(['booking-tracking', id], (old: Record<string, unknown> | undefined) => ({ ...(old || {}), providerLocation: { lat: payload.lat, lng: payload.lng, updatedAt: payload.updatedAt || new Date().toISOString() }, locationFresh: true, locationAgeSeconds: 0, etaMinutes: payload.etaMinutes }));
    });
    ['booking:accepted', 'booking:rejected', 'booking:started', 'booking:arrived', 'booking:work_started', 'booking:completed'].forEach((event) => socket.on(event, refresh));
    return () => {
      socket.off('booking:location');
      ['booking:accepted', 'booking:rejected', 'booking:started', 'booking:arrived', 'booking:work_started', 'booking:completed'].forEach((event) => socket.off(event, refresh));
    };
  }, [id, queryClient]);

  if (isLoading || !booking) return <div className="p-8 text-center text-slate-500">Loading booking...</div>;

  const timelineStatus = booking.status === 'paid' ? 'completed' : booking.status;
  const currentIdx = timeline.findIndex((t) => t.status === timelineStatus);
  const bookingTotal = Math.max(0, Number(booking.finalAmount ?? booking.estimatedAmount ?? 0));
  const legacyAdvancePaid = ['paid', 'refunded'].includes(booking.advancePaymentStatus) || ['paid', 'refunded'].includes(booking.paymentStatus);
  const recordedAdvance = Math.max(0, Number(booking.walletPaidAmount || 0)) + (legacyAdvancePaid ? Math.max(0, Number(booking.onlinePaidAmount || 0)) : 0);
  const actualAdvanceCollected = Math.min(bookingTotal, recordedAdvance > 0 ? recordedAdvance : legacyAdvancePaid ? Math.max(0, Number(booking.advanceAmount || 0)) : 0);
  const finalBalanceDue = Math.max(0, Math.round((bookingTotal - actualAdvanceCollected) * 100) / 100);
  const providerPos = tracking?.providerLocation
    ? [tracking.providerLocation.lat, tracking.providerLocation.lng] as [number, number]
    : undefined;
  const hasCustomerLocation = booking.address?.lat != null && booking.address?.lng != null;
  const customerCenter = hasCustomerLocation
    ? [booking.address.lat, booking.address.lng] as [number, number]
    : [0, 0] as [number, number];

  return (
    <div className="space-y-6">
      <PageHeader title={`Booking #${booking.bookingId}`} description={booking.service?.name} />

      <div className="flex flex-wrap items-center gap-4">
        <Badge status={booking.status}>{booking.status}</Badge>
        <span className="text-xl font-bold">{formatCurrency(booking.finalAmount ?? booking.estimatedAmount ?? 0)}</span>
        {booking.status === 'on_the_way' && hasCustomerLocation && (
          <Link href={`/dashboard/bookings/track?id=${booking._id}`}>
            <Button size="sm">Live Track</Button>
          </Link>
        )}
      </div>

      {(booking.status === 'arrived' || booking.status === 'in_progress') && (
        <Card className="space-y-3 p-5">
          <h3 className="font-semibold">{booking.status === 'arrived' ? 'Confirm service start' : 'Confirm service completion'}</h3>
          <p className="text-sm text-slate-600">
            {booking.status === 'arrived'
              ? 'When the provider is at your location, request a one-time code. Share it with the provider only when you are ready for the work to begin.'
              : 'After the provider has uploaded the work photos, request a completion code and share it only after checking the completed service.'}
          </p>
          <Button disabled={otpRequesting !== null} onClick={async () => {
            const kind = booking.status === 'arrived' ? 'start' : 'completion';
            setOtpRequesting(kind);
            setOtpNotice('');
            try {
              await api.post(`/bookings/${id}/${kind === 'start' ? 'start-otp' : 'completion-otp'}`);
              setOtpNotice(kind === 'start'
                ? 'Start OTP sent to your registered mobile number. Share it with the provider when ready.'
                : 'Completion OTP sent to your registered mobile number. Share it after verifying the work.');
            } catch (error: unknown) {
              const e = error as { response?: { data?: { message?: string } }; message?: string };
              setOtpNotice(e.response?.data?.message || e.message || 'OTP could not be sent. Please try again.');
            } finally {
              setOtpRequesting(null);
            }
          }}>
            {otpRequesting ? 'Sending OTP…' : booking.status === 'arrived' ? 'Send service-start OTP' : 'Send completion OTP'}
          </Button>
          {otpNotice && <p role="status" className="text-sm text-slate-700">{otpNotice}</p>}
          <p className="text-xs text-slate-500">The code is sent to your registered phone. Never share it before you approve the corresponding action.</p>
        </Card>
      )}

      {['pending', 'upcoming'].includes(booking.status) && (
        <Card className="space-y-3 p-5">
          <h3 className="font-semibold">Cancel this booking</h3>
          <p className="text-sm text-slate-600">You can cancel before the provider starts travelling. Any confirmed collected amount will be sent to the admin refund queue for review and wallet refund.</p>
          <Button variant="outline" disabled={cancelling} onClick={async () => {
            if (!window.confirm('Cancel this booking? Any eligible collected amount will enter the refund review process.')) return;
            setCancelling(true);
            try {
              await api.post(`/bookings/${id}/cancel`, { reason: 'Customer cancellation before service started' });
              await queryClient.invalidateQueries({ queryKey: ['booking', id] });
              await queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
            } catch (error: unknown) {
              const e = error as { response?: { data?: { message?: string } }; message?: string };
              alert(e.response?.data?.message || e.message || 'Booking could not be cancelled.');
            } finally {
              setCancelling(false);
            }
          }}>{cancelling ? 'Cancelling…' : 'Cancel Booking'}</Button>
        </Card>
      )}

      <Card className="p-5">
        <h3 className="font-semibold mb-4">Booking Timeline</h3>
        <div className="space-y-4">
          {timeline.map((step, i) => (
            <div key={step.status} className="flex items-center gap-3">
              {i <= currentIdx ? (
                <CheckCircle className="h-6 w-6 text-green-600" />
              ) : (
                <Circle className="h-6 w-6 text-slate-300" />
              )}
              <span className={i <= currentIdx ? 'font-medium' : 'text-slate-400'}>{step.label}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <p className="text-sm text-slate-500">Provider</p>
        <p className="font-medium">{booking.provider?.shopName || booking.provider?.fullName || 'Assigned provider'}</p>
        <p className="mt-2 text-sm text-slate-500">Scheduled</p>
        <p className="font-medium">{new Date(booking.scheduledAt).toLocaleString('en-IN')}</p>
        <p className="mt-2 text-sm text-slate-500">Address</p>
        <p className="font-medium">{booking.address?.line1}, {booking.address?.city}</p>
      </Card>

      {booking.status === 'on_the_way' && booking.address?.lat != null && booking.address?.lng != null && (
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Provider live tracking</h3>
            {tracking?.locationFresh
              ? <span className="text-xs font-medium text-green-700">Live · updated just now</span>
              : <span className="text-xs font-medium text-amber-700">{tracking?.locationAgeSeconds != null ? `Last location update ${Math.floor(tracking.locationAgeSeconds / 60)} min ago` : 'Waiting for provider GPS'}</span>}
          </div>
          <TrackingMap center={customerCenter} providerPosition={tracking?.locationFresh ? providerPos : undefined} etaMinutes={tracking?.locationFresh ? tracking?.etaMinutes : undefined} status={booking.status} height="450px" />
          {!tracking?.locationFresh && <p className="text-xs text-slate-500">Provider GPS is not updating right now. The map will refresh when the provider&apos;s phone shares a new location. ETA is hidden until a fresh GPS update arrives.</p>}
        </Card>
      )}
      {['arrived', 'in_progress'].includes(booking.status) && (
        <Card className="p-4"><p className="text-sm font-medium text-green-700">Provider has arrived. Live GPS sharing is paused for privacy while the service is underway; booking status updates continue.</p></Card>
      )}
      {booking.status === 'completed' && finalBalanceDue > 0 && booking.finalPaymentStatus !== 'paid' && (
        <Card className="space-y-3 p-5">
          <h3 className="font-semibold">Outstanding final balance</h3>
          <p className="text-sm text-slate-600">Advance collected: {formatCurrency(actualAdvanceCollected)} · Remaining: {formatCurrency(finalBalanceDue)}</p>
          {booking.paymentMethod === 'cod' ? (
            <p className="text-sm text-amber-700">Collect this remaining parts amount in cash after service. The provider will confirm receipt.</p>
          ) : (
            <Button onClick={async () => {
              try {
                await payWithPayU({ bookingId: booking._id });
              } catch (error: unknown) {
                const e = error as { response?: { data?: { message?: string } }; message?: string };
                alert(e.response?.data?.message || e.message || 'Could not start final payment');
              }
            }}>Pay final balance {formatCurrency(finalBalanceDue)}</Button>
          )}
        </Card>
      )}
      {booking.status === 'completed' && booking.finalPaymentStatus === 'paid' && (
        <p className="text-sm font-medium text-green-700">Final balance payment received.</p>
      )}
      {booking.status === 'completed' && !booking.customerRating && !reviewSubmitted && (
        <Card className="space-y-3 p-5">
          <h3 className="font-semibold">Rate your service</h3>
          <select className="w-full rounded-lg border p-2" value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))}>
            <option value={5}>★★★★★ — Excellent</option><option value={4}>★★★★ — Good</option><option value={3}>★★★ — Average</option><option value={2}>★★ — Poor</option><option value={1}>★ — Very poor</option>
          </select>
          <textarea className="w-full rounded-lg border p-3 text-sm" rows={3} placeholder="Share your experience (optional)" value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} />
          <Button disabled={reviewSubmitting} onClick={async () => {
            setReviewSubmitting(true);
            try { await api.post('/reviews', { booking: booking._id, rating: reviewRating, comment: reviewComment }); setReviewSubmitted(true); }
            catch (error: unknown) { const e = error as { response?: { data?: { message?: string } } }; alert(e.response?.data?.message || 'Could not submit review'); }
            finally { setReviewSubmitting(false); }
          }}>{reviewSubmitting ? 'Submitting…' : 'Submit Review'}</Button>
        </Card>
      )}
      {(booking.customerRating || reviewSubmitted) && <p className="text-sm font-medium text-green-700">Thank you for reviewing this service.</p>}
      {booking.workPhotos?.length > 0 && <Card className="p-5"><h3 className="mb-3 font-semibold">Work Completion Photos</h3><div className="grid grid-cols-2 gap-3">{booking.workPhotos.map((url: string) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Completed work" className="h-36 w-full rounded-lg object-cover" /></a>)}</div></Card>}
    </div>
  );
}
