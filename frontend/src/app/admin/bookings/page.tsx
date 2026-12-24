'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import Link from 'next/link';

export default function AdminBookingsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const { data: bookings, isLoading } = useQuery({
    queryKey: ['admin-bookings'],
    queryFn: async () => {
      const res = await api.get('/admin/bookings');
      return res.data.data;
    },
    refetchInterval: 10000,
  });

  const filteredBookings = useMemo(() => (bookings || []).filter((b: { bookingId?: string; service?: { name?: string }; customer?: { name?: string }; address?: { city?: string }; status?: string }) => (status === 'all' || b.status === status) && `${b.bookingId || ''} ${b.service?.name || ''} ${b.customer?.name || ''} ${b.address?.city || ''}`.toLowerCase().includes(search.trim().toLowerCase())), [bookings, status, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold text-brand-navy">Booking Management</h1><div className="flex flex-wrap gap-2"><Input placeholder="Search booking, customer, service, city..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" /><select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="all">All statuses</option>{['pending','upcoming','on_the_way','arrived','in_progress','completed','paid','cancelled'].map((value) => <option key={value} value={value}>{value.replaceAll('_',' ')}</option>)}</select></div></div>
      {isLoading && <Skeleton className="h-24" />}
      {!isLoading && !bookings?.length && <p className="text-sm text-slate-500">No bookings found.</p>}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b bg-slate-50"><th className="p-3 text-left">ID</th><th>Service</th><th>Customer</th><th>Status</th><th>Amount</th><th>Payment</th><th>City</th><th>ETA</th></tr></thead>
          <tbody>
            {filteredBookings.map((b: { _id: string; bookingId: string; service?: { name: string }; customer?: { name: string }; address?: { city?: string }; status: string; estimatedAmount: number; etaMinutes?: number; paymentStatus?: string }, i: number) => (
              <tr key={i} className="border-b">
                <td className="p-3"><Link className="text-brand-orange underline" href={`/admin/bookings/${b._id}`}>#{b.bookingId}</Link></td>
                <td>{b.service?.name}</td>
                <td>{b.customer?.name}</td>
                <td><Badge status={b.status}>{b.status}</Badge></td>
                <td className="font-semibold">{formatCurrency(b.estimatedAmount)}</td><td>{b.paymentStatus || '—'}</td><td>{b.address?.city || '—'}</td><td>{b.etaMinutes != null ? `${b.etaMinutes} min` : '—'}</td>
              </tr>
            ))}
            {!isLoading && filteredBookings.length === 0 && <tr><td colSpan={8} className="p-5 text-center text-slate-500">No bookings match these filters.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
