'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TrackingMap } from '@/components/maps/TrackingMap';
import { formatCurrency } from '@/lib/utils';
import { payWithPayU } from '@/lib/payu';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { CheckCircle, Circle, ShieldCheck, Wallet, ReceiptText, MapPin, Clock3 } from 'lucide-react';
import { useState } from 'react';

const timeline = [
  { status: 'pending', label: 'Booking placed' },
  { status: 'upcoming', label: 'Provider accepted' },
  { status: 'in_progress', label: 'Service in progress' },
  { status: 'customer_approved', label: 'Customer approved' },
  { status: 'completed', label: 'Service completed' },
];

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data: booking, isLoading } = useQuery({
    queryKey: ['booking', id],
    queryFn: async () => (await api.get(`/bookings/${id}`)).data.data,
    refetchInterval: 10000,
  });
  const { data: tracking } = useQuery({
    queryKey: ['booking-tracking', id],
    queryFn: async () => (await api.get(`/bookings/${id}/tracking`)).data.data,
    enabled: Boolean(booking && ['upcoming', 'in_progress'].includes(booking.status)),
    refetchInterval: 5000,
  });

  const refresh = async () => queryClient.invalidateQueries({ queryKey: ['booking', id] });
  const approveBill = async () => {
    setBusy(true);
    try { await api.post(`/bookings/${id}/parts/approve`); toast.success('Final bill approved'); await refresh(); }
    catch (e: any) { toast.error(e.response?.data?.message || 'Could not approve bill'); }
    finally { setBusy(false); }
  };
  const payBalance = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/payments/order', { bookingId: id });
      if (!data.payu) throw new Error('Payment gateway response missing');
      await payWithPayU({ payuPayload: data.payu });
    } catch (e: any) { toast.error(e.response?.data?.message || e.message || 'Could not start payment'); setBusy(false); }
  };
  const confirmCash = async () => {
    setBusy(true);
    try { await api.post(`/bookings/${id}/parts/cod-confirm`); toast.success('Cash payment acknowledged'); await refresh(); }
    catch (e: any) { toast.error(e.response?.data?.message || 'Could not confirm cash'); }
    finally { setBusy(false); }
  };
  const approveCompletion = async () => {
    setBusy(true);
    try { await api.post(`/bookings/${id}/approve-completion`); toast.success('Completion approved'); await refresh(); }
    catch (e: any) { toast.error(e.response?.data?.message || 'Could not approve completion'); }
    finally { setBusy(false); }
  };

  if (isLoading || !booking) return <div className="p-8 text-center text-slate-500">Loading booking...</div>;
  const currentIdx = timeline.findIndex((t) => t.status === booking.status);
  const providerPos = tracking?.providerLocation ? [tracking.providerLocation.lat, tracking.providerLocation.lng] as [number, number] : undefined;
  const customerCenter = booking.address?.lat && booking.address?.lng ? [booking.address.lat, booking.address.lng] as [number, number] : [25.5941, 85.1376] as [number, number];
  const balance = Number(booking.balanceAmount || 0);
  const canApproveBill = booking.status === 'in_progress' && booking.partsBillUrl && !booking.partsApproved;
  const canSettle = booking.status === 'in_progress' && booking.partsApproved && balance > 0 && booking.balancePaymentStatus === 'pending';
  const canConfirmCash = canSettle && booking.paymentMethod === 'cod';
  const canApproveCompletion = booking.status === 'in_progress' && (!balance || ['paid', 'cash_confirmed'].includes(booking.balancePaymentStatus)) && !booking.customerCompletionApprovedAt;

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <PageHeader title={`Booking #${booking.bookingId}`} description={booking.service?.name || 'Service booking'} />
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b1f4d] via-[#173b78] to-[#ff7a00] p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-sm text-white/75">Booking status</p><h2 className="mt-1 text-2xl font-bold capitalize">{booking.status.replace('_', ' ')}</h2><p className="mt-2 text-sm text-white/80">Your booking is protected with milestone-based payments.</p></div>
          <div className="rounded-2xl bg-white/15 p-3"><ShieldCheck className="h-8 w-8" /></div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/70">Advance paid</p><p className="mt-1 text-xl font-bold">{formatCurrency(booking.advanceAmount || 0)}</p></div>
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/70">Final bill</p><p className="mt-1 text-xl font-bold">{formatCurrency(balance)}</p></div>
          <div className="col-span-2 rounded-2xl bg-white/10 p-3 sm:col-span-1"><p className="text-xs text-white/70">Payment mode</p><p className="mt-1 text-lg font-bold">{booking.paymentMethod === 'cod' ? 'COD for balance' : 'Online balance'}</p></div>
        </div>
      </section>

      <Card className="p-5">
        <h3 className="mb-4 flex items-center gap-2 font-semibold"><Wallet className="h-5 w-5 text-brand-orange" /> Transparent price breakdown</h3>
        <div className="space-y-3 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Travel ({booking.travelDistanceKm || 0} km)</span><b>{formatCurrency(booking.travelCharge || 0)}</b></div>
          <div className="flex justify-between"><span className="text-slate-500">Provider labour</span><b>{formatCurrency(booking.labourCharge || 0)}</b></div>
          <div className="flex justify-between border-t pt-3"><span>Paid at booking</span><b className="text-emerald-600">{formatCurrency(booking.advanceAmount || 0)}</b></div>
          <div className="flex justify-between"><span className="text-slate-500">Actual work / parts bill</span><b>{formatCurrency(balance)}</b></div>
          <div className="flex justify-between border-t pt-3 text-base"><span className="font-semibold">Total payable</span><b>{formatCurrency(Number(booking.advanceAmount || 0) + balance)}</b></div>
        </div>
        <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">No parts estimate is charged at booking. The remaining amount is requested only after the provider submits the actual work and parts bill.</p>
      </Card>

      {booking.partsBillUrl && (
        <Card className="space-y-4 p-5">
          <h3 className="flex items-center gap-2 font-semibold"><ReceiptText className="h-5 w-5 text-brand-orange" /> Provider's final bill</h3>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-4"><div><p className="text-sm text-slate-500">Actual parts / additional work</p><p className="text-2xl font-bold">{formatCurrency(balance)}</p></div><Badge status={booking.partsApproved ? 'completed' : 'pending'}>{booking.partsApproved ? 'Approved' : 'Awaiting approval'}</Badge></div>
          {booking.partsBillNote && <p className="text-sm text-slate-600">{booking.partsBillNote}</p>}
          <a href={booking.partsBillUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand-orange underline">View bill / work photos</a>
          {canApproveBill && <Button className="w-full" onClick={approveBill} disabled={busy}>Approve final bill</Button>}
          {booking.partsApproved && balance > 0 && <p className="text-sm text-emerald-700">Bill approved. Remaining payment: {booking.balancePaymentStatus}</p>}
          {canSettle && booking.paymentMethod !== 'cod' && <Button className="w-full" onClick={payBalance} disabled={busy}>Pay remaining {formatCurrency(balance)} online</Button>}
          {canConfirmCash && <Button className="w-full" onClick={confirmCash} disabled={busy}>Confirm cash paid {formatCurrency(balance)}</Button>}
        </Card>
      )}

      {canApproveCompletion && <Card className="space-y-3 border-emerald-200 p-5"><h3 className="font-semibold">Is the service completed to your satisfaction?</h3><p className="text-sm text-slate-500">Approve only after checking the work. This confirms the provider can close the booking.</p><Button className="w-full" onClick={approveCompletion} disabled={busy}>Approve service completion</Button></Card>}
      {booking.customerCompletionApprovedAt && booking.status !== 'completed' && <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">Completion approved. Provider can now close this booking.</p>}

      <Card className="p-5">
        <h3 className="mb-4 font-semibold">Booking journey</h3>
        <div className="space-y-4">{timeline.map((step, i) => <div key={step.status} className="flex items-center gap-3">{i <= currentIdx ? <CheckCircle className="h-6 w-6 text-emerald-600" /> : <Circle className="h-6 w-6 text-slate-300" />}<span className={i <= currentIdx ? 'font-medium' : 'text-slate-400'}>{step.label}</span></div>)}</div>
      </Card>
      <Card className="p-5">
        <div className="grid gap-4 sm:grid-cols-2"><div><p className="text-xs text-slate-500">Provider</p><p className="font-semibold">{booking.provider?.shopName || booking.provider?.fullName || 'Assigned provider'}</p></div><div><p className="text-xs text-slate-500">Scheduled</p><p className="flex items-center gap-2 font-medium"><Clock3 className="h-4 w-4" />{new Date(booking.scheduledAt).toLocaleString('en-IN')}</p></div><div className="sm:col-span-2"><p className="text-xs text-slate-500">Service address</p><p className="flex items-center gap-2 font-medium"><MapPin className="h-4 w-4" />{booking.address?.line1}, {booking.address?.city}</p></div></div>
      </Card>
      {['upcoming', 'in_progress'].includes(booking.status) && <TrackingMap center={customerCenter} providerPosition={providerPos} height="400px" />}
      <Link href="/dashboard/bookings" className="text-sm font-semibold text-brand-orange">← Back to my bookings</Link>
    </div>
  );
}
