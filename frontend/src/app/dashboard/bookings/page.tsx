'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import { SERVICES } from '@/data/services';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';

const tabs = ['all', 'upcoming', 'ongoing', 'completed', 'cancelled'] as const;

export default function BookingsPage() {
  const [tab, setTab] = useState<string>('all');
  const queryClient = useQueryClient();
  const sendStartOtp = useMutation({
    mutationFn: async (bookingId: string) => api.post(`/bookings/${bookingId}/start-otp`),
    onSuccess: (response) => toast.success(response?.data?.message || 'Service-start OTP sent to your registered email.'),
    onError: (error: unknown) => {
      const apiError = error as { response?: { data?: { message?: string } } };
      toast.error(apiError.response?.data?.message || 'OTP भेजा नहीं जा सका। कृपया दोबारा कोशिश करें।');
    },
  });
  const deleteBooking = useMutation({
    mutationFn: async (bookingId: string) => api.delete(`/bookings/${bookingId}/my-history`),
    onSuccess: () => {
      toast.success('Booking history se entry hata di gayi. Payment records safe hain.');
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
  });

  const { data: bookings, isLoading } = useQuery({
    queryKey: ['bookings', tab],
    queryFn: async () => {
      const res = await api.get(`/bookings/my${tab !== 'all' ? `?status=${tab}` : ''}`);
      return res.data.data;
    },
  });

  const bookingList = bookings || [];
  const paidCount = bookingList.filter((b: { paymentStatus?: string; advancePaymentStatus?: string }) => b.paymentStatus === 'paid' || b.advancePaymentStatus === 'paid').length;
  const activeCount = bookingList.filter((b: { status: string }) => ['pending', 'upcoming', 'on_the_way', 'arrived', 'in_progress'].includes(b.status)).length;
  const completedCount = bookingList.filter((b: { status: string }) => b.status === 'completed').length;

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-r from-[#0b1f4d] to-[#173b78] p-5 text-white shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-300">ServDeal Customer</p>
        <h1 className="mt-1 text-2xl font-bold">My Bookings</h1>
        <p className="mt-1 text-sm text-blue-100">Track service progress and verify your payment status in one place.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">Total bookings</p><p className="mt-1 text-2xl font-bold text-brand-navy">{bookingList.length}</p></div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4"><p className="text-xs text-emerald-700">Payment done</p><p className="mt-1 text-2xl font-bold text-brand-navy">{paidCount}</p></div>
        <div className="rounded-xl border border-blue-100 bg-blue-50 p-4"><p className="text-xs text-blue-700">In progress / upcoming</p><p className="mt-1 text-2xl font-bold text-brand-navy">{activeCount}</p></div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs text-slate-600">Completed</p><p className="mt-1 text-2xl font-bold text-brand-navy">{completedCount}</p></div>
      </div>

      <div className="mb-6 flex gap-2 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium capitalize ${tab === t ? 'bg-brand-orange text-white' : 'bg-white text-slate-600 card-shadow'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <div className="space-y-3">
          {bookings?.length === 0 && <p className="text-sm text-slate-500">No bookings found.</p>}
          {(bookings || []).map((b: { _id: string; bookingId: string; service: { name: string }; status: string; paymentStatus?: string; advancePaymentStatus?: string; finalPaymentStatus?: string; scheduledAt: string; address?: { city?: string }; estimatedAmount?: number; finalAmount?: number }) => {
            const slug = SERVICES.find((s) => b.service?.name?.includes(s.name.split(' ')[0]))?.slug || 'electrician';
            return (
              <Card key={b._id} className="flex flex-wrap items-center gap-4 p-4">
                <ServiceIcon name={SERVICES.find((s) => s.slug === slug)?.icon || 'Zap'} className="bg-amber-100" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{b.service?.name}</p>
                  <p className="text-xs text-slate-500">
                    #{b.bookingId} · {new Date(b.scheduledAt).toLocaleString('en-IN')} · {b.address?.city}
                  </p>
                </div>
                <div className="flex flex-col items-start gap-1"><Badge status={b.status}>{b.status}</Badge>{(b.paymentStatus === 'paid' || b.advancePaymentStatus === 'paid') && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"><span aria-hidden="true">✓</span> Payment Done</span>}{b.finalPaymentStatus === 'paid' && <span className="text-xs font-medium text-emerald-700">Full payment received</span>}</div>
                <p className="font-bold">{formatCurrency(b.finalAmount ?? b.estimatedAmount ?? 0)}</p>
                <div className="flex gap-2">
                  {['on_the_way', 'arrived', 'in_progress'].includes(b.status) && (
                    <Link href={`/dashboard/bookings/track?id=${b._id}`}><Button size="sm" variant="secondary">Track</Button></Link>
                  )}
                  {b.status === 'arrived' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={sendStartOtp.isPending}
                      onClick={() => sendStartOtp.mutate(b._id)}
                    >
                      {sendStartOtp.isPending ? 'Sending OTP…' : 'Get Start OTP'}
                    </Button>
                  )}
                  {b.status === 'completed' && <Link href={'/dashboard/bookings/' + b._id}><Button size="sm" variant="outline">Rate Service</Button></Link>}
                  {((b.status === 'pending' && ['pending', 'failed'].includes(b.paymentStatus || 'pending')) || (b.status === 'cancelled' && b.paymentStatus === 'failed')) && (
                    <Button size="sm" variant="outline" disabled={deleteBooking.isPending} onClick={() => {
                      if (window.confirm('क्या आप इस Pending/Failed booking को अपनी Booking History से हटाना चाहते हैं? Pending booking तभी हटेगी जब payment शुरू न हुआ हो और wallet से कोई रकम न कटी हो। Payment और refund records सुरक्षित रहेंगे।')) {
                        deleteBooking.mutate(b._id, { onError: (error: unknown) => { const apiError = error as { response?: { data?: { message?: string } } }; toast.error(apiError.response?.data?.message || 'Booking हटाई नहीं जा सकी। कृपया payment status जाँचें।'); } });
                      }
                    }}>Delete</Button>
                  )}
                  <Link href={`/dashboard/bookings/${b._id}`}><ChevronRight className="h-5 w-5 text-slate-400" /></Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
