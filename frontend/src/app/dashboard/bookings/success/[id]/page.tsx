'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock3, Home, ReceiptText, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { useEffect, useRef } from 'react';
import { playServDealSound } from '@/lib/notificationSound';

type Booking = {
  _id: string;
  bookingId: string;
  status: string;
  paymentStatus?: string;
  advancePaymentStatus?: string;
  finalPaymentStatus?: string;
  advanceAmount?: number;
  estimatedAmount?: number;
  finalAmount?: number;
  service?: { name?: string };
  category?: string;
  scheduledAt?: string;
  provider?: { fullName?: string; shopName?: string; profilePicture?: string; phone?: string };
};

export default function BookingPaymentSuccessPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const intentData = searchParams.get('upiIntent') || '';
  const upiHref = intentData.startsWith('upi://') ? intentData : intentData.startsWith('pa=') ? `upi://pay?${intentData}` : '';
  const { data: booking, isLoading, isError } = useQuery<Booking>({
    queryKey: ['booking-payment-success', id],
    queryFn: async () => {
      const response = await api.get(`/payments/booking/${id}/status`, { headers: { 'Cache-Control': 'no-cache' }, params: { _refresh: Date.now() } });
      if (response.data?.booking) return response.data.booking;
      const fallback = await api.get(`/bookings/${id}`, { headers: { 'Cache-Control': 'no-cache' }, params: { _refresh: Date.now() } });
      return fallback.data.data;
    },
    enabled: Boolean(id),
    refetchInterval: (query) => {
      const item = query.state.data;
      return item?.paymentStatus === 'paid' || item?.advancePaymentStatus === 'paid' || item?.paymentStatus === 'failed' || item?.advancePaymentStatus === 'failed' ? false : 15000;
    },
    refetchOnWindowFocus: true,
  });

  const paymentConfirmed = booking?.paymentStatus === 'paid' || booking?.advancePaymentStatus === 'paid';
  const paymentSoundPlayed = useRef(false);
  useEffect(() => {
    if (paymentConfirmed && !paymentSoundPlayed.current) {
      paymentSoundPlayed.current = true;
      playServDealSound('payment_success');
    }
  }, [paymentConfirmed]);

  return (
    <main className="mx-auto flex min-h-[75vh] max-w-2xl items-center justify-center px-4 py-10">
      <section className="relative w-full overflow-hidden rounded-3xl border border-emerald-100 bg-white p-6 text-center shadow-xl sm:p-10">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500" />
        {paymentConfirmed ? (
          <>
            <div className="success-pop mx-auto mb-5 flex h-24 w-24 items-center justify-center rounded-full bg-emerald-50">
              <CheckCircle2 className="h-16 w-16 text-emerald-600" strokeWidth={1.8} />
            </div>
            <p className="mb-2 text-sm font-bold uppercase tracking-[0.2em] text-emerald-700">Payment Successful</p>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Service Booked!</h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
              आपका भुगतान सफलतापूर्वक प्राप्त हो गया है और आपकी booking दर्ज हो गई है। Provider request की स्थिति Booking Details में अपडेट होगी।
            </p>
            <div className="mx-auto mt-7 max-w-md rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 text-left">
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="text-sm text-slate-600">Payment status</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800"><ShieldCheck className="h-4 w-4" /> DONE</span>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between gap-3"><span className="text-slate-500">Booking ID</span><strong className="text-slate-900">#{booking?.bookingId || id}</strong></div>
                <div className="flex justify-between gap-3"><span className="text-slate-500">Service</span><strong className="text-right text-slate-900">{booking?.service?.name || booking?.category || 'Service booking'}</strong></div>
                <div className="flex justify-between gap-3"><span className="text-slate-500">Booking status</span><strong className="capitalize text-slate-900">{(booking?.status || 'pending').replaceAll('_', ' ')}</strong></div>
                <div className="flex justify-between gap-3"><span className="text-slate-500">Paid amount</span><strong className="text-slate-900">{formatCurrency(booking?.advanceAmount ?? booking?.estimatedAmount ?? 0)}</strong></div>
              </div>
            </div>
            <p className="mt-4 text-xs text-slate-500">Provider request और acceptance की स्थिति Booking Details में देखें। Provider के रास्ते में आने पर live tracking उपलब्ध होगी।</p>
            {booking?.provider && <div className="mx-auto mt-5 flex max-w-md items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left">{booking.provider.profilePicture ? <img src={booking.provider.profilePicture} alt="Provider" className="h-14 w-14 rounded-full object-cover" /> : <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-100 text-lg font-bold text-blue-800">{(booking.provider.fullName || booking.provider.shopName || "P").slice(0,1)}</div>}<div><p className="text-xs text-slate-500">Assigned provider</p><p className="font-bold text-slate-900">{booking.provider.fullName || booking.provider.shopName || "Selected provider"}</p><p className="text-xs text-slate-500">Booking request status · Check Booking Details</p></div></div>}
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/dashboard/bookings" className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-orange px-6 py-3 font-semibold text-white shadow-sm transition hover:brightness-95"><ReceiptText className="h-5 w-5" /> View Booking History</Link>
              <Link href="/dashboard" className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-6 py-3 font-semibold text-slate-700 hover:bg-slate-50"><Home className="h-5 w-5" /> Dashboard</Link>
            </div>
          </>
        ) : (
          <>
            <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-amber-50">
              <Clock3 className="h-12 w-12 animate-pulse text-amber-600" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Confirming your payment…</h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
              PayU से payment confirmation मिलते ही booking status यहाँ दिख जाएगा। कृपया इस पेज को बंद न करें और दोबारा payment न करें।
            </p>
            {upiHref && (
              <div className="mx-auto mt-6 max-w-md rounded-2xl border border-orange-200 bg-orange-50 p-5 text-left">
                <p className="font-bold text-slate-900">Complete your UPI payment</p>
                <p className="mt-1 text-sm text-slate-600">Tap below to open a UPI app. After approving the payment, return to this page; ServDeal will verify it automatically.</p>
                <a href={upiHref} className="mt-4 flex w-full items-center justify-center rounded-xl bg-brand-orange px-5 py-3 font-bold text-white hover:brightness-95">Open UPI App &amp; Pay</a>
                <p className="mt-2 text-xs text-slate-500">Payment remains pending until PayU confirms it. Do not pay twice.</p>
              </div>
            )}
            {isError && <p role="alert" className="mt-4 text-sm text-rose-600">Booking status अभी load नहीं हुआ। Booking History खोलकर status जाँचें या कुछ देर बाद refresh करें।</p>}
            {isLoading && <p className="mt-4 text-xs text-slate-400">Checking secure payment status…</p>}
            <Link href="/dashboard/bookings" className="mt-7 inline-flex rounded-xl border border-slate-200 px-6 py-3 font-semibold text-slate-700 hover:bg-slate-50">Open Booking History</Link>
          </>
        )}
      </section>
      <style jsx>{`
        .success-pop { animation: success-pop .65s cubic-bezier(.2,.8,.2,1) both; }
        @keyframes success-pop { 0% { transform: scale(.55); opacity: 0; } 70% { transform: scale(1.12); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .success-pop { animation: none; } }
      `}</style>
    </main>
  );
}
