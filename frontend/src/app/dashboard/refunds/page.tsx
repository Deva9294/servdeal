'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { RotateCcw, Clock, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import api from '@/lib/api';

export default function RefundsPage() {
  const [status, setStatus] = useState('all');
  const [bookingId, setBookingId] = useState('');
  const [reason, setReason] = useState('');
  const queryClient = useQueryClient();

  const { data: bookings = [] } = useQuery({
    queryKey: ['refund-eligible-bookings'],
    queryFn: async () => {
      const res = await api.get('/bookings/my?status=all');
      return (res.data.data || []).filter((b: { _id: string; status: string; paymentStatus?: string; advancePaymentStatus?: string; finalPaymentStatus?: string; refundedAmount?: number; refundReservedAmount?: number; walletPaidAmount?: number; onlinePaidAmount?: number; advanceAmount?: number; finalAmount?: number }) => {
        const paid = b.paymentStatus === 'paid' || b.advancePaymentStatus === 'paid' || b.finalPaymentStatus === 'paid';
        const recordedAdvance = Number(b.walletPaidAmount || 0) + Number(b.onlinePaidAmount || 0);
        const collectedAdvance = recordedAdvance > 0 ? recordedAdvance : (b.paymentStatus === 'paid' || b.advancePaymentStatus === 'paid' ? Number(b.advanceAmount || 0) : 0);
        const collected = collectedAdvance + (b.finalPaymentStatus === 'paid' ? Math.max(0, Number(b.finalAmount || 0) - Number(b.advanceAmount || 0)) : 0);
        return paid && !['completed', 'paid'].includes(b.status) && collected > Number(b.refundedAmount || 0) + Number(b.refundReservedAmount || 0);
      });
    },
  });

  const requestMutation = useMutation({
    mutationFn: () => api.post('/refunds/request', { bookingId, reason: reason.trim() }),
    onSuccess: () => {
      setBookingId(''); setReason('');
      queryClient.invalidateQueries({ queryKey: ['refunds'] });
      queryClient.invalidateQueries({ queryKey: ['refund-eligible-bookings'] });
    },
  });

  const { data: refunds, isLoading } = useQuery({
    queryKey: ['refunds', status],
    queryFn: async () => {
      const res = await api.get(`/refunds/my?status=${status}`);
      return res.data.data || [];
    },
  });

  const statusBadge = (s: string) => {
    const map: Record<string, string> = {
      pending: 'bg-amber-100 text-amber-700',
      approved: 'bg-blue-100 text-blue-700',
      processing: 'bg-purple-100 text-purple-700',
      completed: 'bg-emerald-100 text-emerald-700',
      failed: 'bg-red-100 text-red-700',
      rejected: 'bg-red-100 text-red-700',
    };
    return map[s] || 'bg-slate-100 text-slate-700';
  };

  const statusIcon = (s: string) => {
    switch (s) {
      case 'completed':
        return <CheckCircle className="h-5 w-5 text-emerald-500" />;
      case 'rejected':
        return <XCircle className="h-5 w-5 text-red-500" />;
      case 'pending':
        return <Clock className="h-5 w-5 text-amber-500" />;
      default:
        return <Loader2 className="h-5 w-5 text-blue-500" />;
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">My Refunds</h1>
        <p className="text-slate-500">Track your refund requests and status</p>
      </div>

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Request a refund</h2>
        <p className="mt-1 text-sm text-slate-500">Choose a paid booking that has not been completed and explain the issue. Approved refunds are credited to your ServDeal wallet.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1.5fr_auto]">
          <select value={bookingId} onChange={(e) => setBookingId(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800">
            <option value="">Select eligible booking</option>
            {bookings.map((b: { _id: string; bookingId: string; category?: string }) => <option key={b._id} value={b._id}>{b.bookingId} · {b.category || 'Service booking'}</option>)}
          </select>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} placeholder="Reason for refund request" className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800" />
          <button onClick={() => requestMutation.mutate()} disabled={!bookingId || reason.trim().length < 5 || requestMutation.isPending} className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{requestMutation.isPending ? 'Submitting…' : 'Submit request'}</button>
        </div>
        {requestMutation.isError && <p role="alert" className="mt-2 text-sm text-red-600">{(requestMutation.error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Could not submit refund request.'}</p>}
        {requestMutation.isSuccess && <p role="status" className="mt-2 text-sm text-emerald-700">Refund request submitted for Admin review.</p>}
        {!bookings.length && <p className="mt-2 text-xs text-slate-500">No eligible paid bookings are currently available for a refund request.</p>}
      </section>

      <div className="mb-4 flex gap-2">
        {['all', 'pending', 'approved', 'processing', 'completed', 'rejected'].map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition ${
              status === s ? 'bg-orange-500 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white">
        {isLoading ? (
          <div className="p-8 text-center text-slate-500">Loading...</div>
        ) : !refunds?.length ? (
          <div className="flex flex-col items-center p-12 text-center">
            <RotateCcw className="h-12 w-12 text-slate-300" />
            <p className="mt-4 font-medium text-slate-900">No refunds yet</p>
            <p className="mt-1 text-sm text-slate-500">Your refund history will appear here</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {refunds.map((r: { _id: string; status: string; booking?: { bookingId?: string }; createdAt: string; amount?: number; reason: string; refundMethod?: string }) => (
              <motion.div
                key={r._id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-center justify-between p-4"
              >
                <div className="flex items-center gap-3">
                  {statusIcon(r.status)}
                  <div>
                    <p className="font-medium text-slate-900">Refund #{r._id.slice(-6).toUpperCase()}</p>
                    <p className="text-xs text-slate-500">
                      Booking {r.booking?.bookingId || ''} · {new Date(r.createdAt).toLocaleDateString('en-IN')}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">{r.reason}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-slate-900">₹{r.amount?.toLocaleString('en-IN')}</p>
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge(r.status)}`}>
                    {r.status}
                  </span>
                  {r.refundMethod && (
                    <p className="mt-1 text-xs text-slate-500 capitalize">{r.refundMethod.replace('_', ' ')}</p>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
