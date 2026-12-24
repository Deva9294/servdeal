'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import Link from 'next/link';

interface Booking {
  _id: string;
  bookingId: string;
  service?: { name?: string };
  customer?: { name?: string };
  address?: { city?: string };
  status: string;
  estimatedAmount?: number;
  finalAmount?: number;
  etaMinutes?: number;
  paymentStatus?: string;
}

interface BookingResponse {
  data: Booking[];
  pagination?: { page: number; limit: number; total: number; pages: number };
}

const PAGE_SIZE = 25;
const statuses = ['pending', 'upcoming', 'on_the_way', 'arrived', 'in_progress', 'completed', 'paid', 'cancelled'];

export default function AdminBookingsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useQuery<BookingResponse>({
    queryKey: ['admin-bookings', search, status, page],
    queryFn: async () => {
      const res = await api.get('/admin/bookings', { params: { search: search.trim(), status, page, limit: PAGE_SIZE } });
      return { data: res.data.data || [], pagination: res.data.pagination };
    },
    refetchInterval: 10000,
    placeholderData: (previous) => previous,
  });

  const bookings = data?.data || [];
  const pagination = data?.pagination;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-navy">Booking Management</h1>
          <p className="mt-1 text-sm text-slate-500">Search and review bookings across all cities.</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Input placeholder="Search ID, customer, service, city..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-full sm:w-64" />
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="all">All statuses</option>
            {statuses.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
          </select>
        </div>
      </div>

      {isLoading && <Skeleton className="h-24" />}
      {isError && <Card className="p-5 text-sm text-red-600">Bookings could not be loaded. <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button></Card>}
      {!isLoading && !isError && bookings.length === 0 && <p className="text-sm text-slate-500">No bookings match these filters.</p>}

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead><tr className="border-b bg-slate-50"><th className="p-3 text-left">ID</th><th className="p-3 text-left">Service</th><th className="p-3 text-left">Customer</th><th className="p-3 text-left">Status</th><th className="p-3 text-left">Amount</th><th className="p-3 text-left">Payment</th><th className="p-3 text-left">City</th><th className="p-3 text-left">ETA</th></tr></thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b._id} className="border-b last:border-0">
                <td className="p-3"><Link className="font-medium text-brand-orange underline" href={`/admin/bookings/${b._id}`}>#{b.bookingId}</Link></td>
                <td className="p-3">{b.service?.name || '—'}</td>
                <td className="p-3">{b.customer?.name || '—'}</td>
                <td className="p-3"><Badge status={b.status}>{b.status.replaceAll('_', ' ')}</Badge></td>
                <td className="p-3 font-semibold">{formatCurrency(b.finalAmount ?? b.estimatedAmount ?? 0)}</td>
                <td className="p-3">{b.paymentStatus || '—'}</td>
                <td className="p-3">{b.address?.city || '—'}</td>
                <td className="p-3">{b.etaMinutes != null ? `${b.etaMinutes} min` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {pagination ? `Showing ${pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}–${Math.min(pagination.page * pagination.limit, pagination.total)} of ${pagination.total} bookings` : 'Loading booking count…'}
        </p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1 || isLoading} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button>
          <span className="text-sm text-slate-600">{pagination?.pages ? `Page ${page} of ${pagination.pages}` : `Page ${page}`}</span>
          <Button size="sm" variant="outline" disabled={!pagination || page >= pagination.pages || isLoading} onClick={() => setPage((current) => current + 1)}>Next</Button>
        </div>
      </div>
    </div>
  );
}
