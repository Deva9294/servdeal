'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import Link from 'next/link';

type ApiError = { response?: { data?: { message?: string } } };

export default function AdminBookingsPage() {
  const queryClient = useQueryClient();
  const reconcilePayment = async (bookingId: string) => {
    const payuTransactionId = window.prompt('PayU Transaction ID (mihpayid)');
    if (!payuTransactionId?.trim()) return;
    try {
      const response = await api.post(`/admin/payments/reconcile-booking/${encodeURIComponent(bookingId)}`, {
        payuTransactionId: payuTransactionId.trim(),
      });
      window.alert(response.data?.message || 'Payment and booking reconciled successfully.');
      await queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
    } catch (error: unknown) {
      const message = (error as ApiError)?.response?.data?.message;
      window.alert(message || 'Reconciliation could not be completed. No payment will be marked paid without PayU verification.');
    }
  };

  const { data: bookings, isLoading } = useQuery({
    queryKey: ['admin-bookings'],
    queryFn: async () => {
      const res = await api.get('/admin/bookings');
      return res.data.data;
    },
    refetchInterval: 10000,
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-brand-navy">Booking Management</h1>
      {isLoading && <Skeleton className="h-24" />}
      {!isLoading && !bookings?.length && <p className="text-sm text-slate-500">No bookings found.</p>}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b bg-slate-50"><th className="p-3 text-left">ID</th><th>Service</th><th>Customer</th><th>Status</th><th>Amount</th><th>Payment</th><th>ETA</th><th>PayU Recovery</th></tr></thead>
          <tbody>
            {(bookings || []).map((b: { _id: string; bookingId: string; service?: { name: string }; customer?: { name: string }; status: string; estimatedAmount: number; etaMinutes?: number; paymentStatus?: string }, i: number) => (
              <tr key={i} className="border-b">
                <td className="p-3"><Link className="text-brand-orange underline" href={`/admin/bookings/${b._id}`}>#{b.bookingId}</Link></td>
                <td>{b.service?.name}</td>
                <td>{b.customer?.name}</td>
                <td><Badge status={b.status}>{b.status}</Badge></td>
                <td className="font-semibold">{formatCurrency(b.estimatedAmount)}</td><td>{b.paymentStatus || '—'}</td><td>{b.etaMinutes != null ? `${b.etaMinutes} min` : '—'}</td><td><button type="button" onClick={() => reconcilePayment(b.bookingId)} className="rounded-lg bg-brand-navy px-3 py-2 text-xs font-semibold text-white hover:opacity-90">Verify PayU</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
