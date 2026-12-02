'use client';

import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import Link from 'next/link';

export default function AdminBookingsPage() {
  const { data: bookings, isLoading } = useQuery({
    queryKey: ['admin-bookings'],
    queryFn: async () => {
      const res = await api.get('/admin/bookings');
      return res.data.data;
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-brand-navy">Booking Management</h1>
      {isLoading && <Skeleton className="h-24" />}
      {!isLoading && !bookings?.length && <p className="text-sm text-slate-500">No bookings found.</p>}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b bg-slate-50"><th className="p-3 text-left">ID</th><th>Service</th><th>Customer</th><th>Status</th><th>Amount</th><th>Payment</th><th>ETA</th></tr></thead>
          <tbody>
            {(bookings || []).map((b: { bookingId: string; service: { name: string }; customer: { name: string }; status: string; amount: number; address?: { lat?: number; lng?: number; line1?: string; city?: string }; providerLocation?: { lat?: number; lng?: number }; etaMinutes?: number; workPhotos?: string[]; paymentStatus?: string }, i: number) => (
              <tr key={i} className="border-b">
                <td className="p-3"><Link className="text-brand-orange underline" href={`/admin/bookings/${b._id}`}>#{b.bookingId}</Link></td>
                <td>{b.service?.name}</td>
                <td>{b.customer?.name}</td>
                <td><Badge status={b.status}>{b.status}</Badge></td>
                <td className="font-semibold">{formatCurrency(b.amount)}</td><td>{b.paymentStatus || '—'}</td><td>{b.etaMinutes != null ? `${b.etaMinutes} min` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
