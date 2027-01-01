'use client';

import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import Link from 'next/link';

type ApiError = { response?: { data?: { message?: string } } };
type AdminBooking = {
  _id: string;
  bookingId: string;
  service?: { name?: string };
  customer?: { name?: string; city?: string; state?: string };
  address?: { city?: string; state?: string };
  serviceAddress?: { city?: string; state?: string };
  status: string;
  estimatedAmount: number;
  etaMinutes?: number;
  paymentStatus?: string;
};

const bookingCity = (booking: AdminBooking) =>
  booking.customer?.city || booking.address?.city || booking.serviceAddress?.city || '';

export default function AdminBookingsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');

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

  const { data: bookings, isLoading, error } = useQuery({
    queryKey: ['admin-bookings'],
    queryFn: async () => {
      const res = await api.get('/admin/bookings');
      return (Array.isArray(res.data.data) ? res.data.data : []) as AdminBooking[];
    },
    refetchInterval: 10000,
  });

  const cityOptions = useMemo(
    () => [...new Set((bookings || []).map(bookingCity).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [bookings],
  );
  const visibleBookings = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (bookings || []).filter((booking) => {
      const matchesSearch = !term || [
        booking.bookingId,
        booking.customer?.name,
        booking.service?.name,
        bookingCity(booking),
        booking.status,
        booking.paymentStatus,
      ].some((value) => String(value || '').toLowerCase().includes(term));
      const matchesStatus = statusFilter === 'all' || booking.status === statusFilter;
      const matchesCity = cityFilter === 'all'
        || (cityFilter === '__unknown__' ? !bookingCity(booking) : bookingCity(booking) === cityFilter);
      return matchesSearch && matchesStatus && matchesCity;
    });
  }, [bookings, search, statusFilter, cityFilter]);
  const statusOptions = useMemo(
    () => [...new Set((bookings || []).map((booking) => booking.status).filter(Boolean))].sort(),
    [bookings],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-navy">Booking Management</h1>
          <p className="mt-1 text-xs text-slate-500">{visibleBookings.length} shown · {bookings?.length || 0} total bookings loaded</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <input aria-label="Search bookings" placeholder="Search ID, customer, service..." value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-52 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:w-64" />
          <select aria-label="Filter bookings by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="all">All statuses</option>
            {statusOptions.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
          </select>
          <select aria-label="Filter bookings by city" value={cityFilter} onChange={(event) => setCityFilter(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="all">All cities</option>
            {cityOptions.map((city) => <option key={city} value={city}>{city}</option>)}
            <option value="__unknown__">City not set</option>
          </select>
        </div>
      </div>
      {isLoading && <Skeleton className="h-24" />}
      {error && <p className="text-sm text-red-600">Bookings could not be loaded. Please refresh.</p>}
      {!isLoading && !error && !visibleBookings.length && <p className="text-sm text-slate-500">No bookings match these filters.</p>}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b bg-slate-50"><th className="p-3 text-left">ID</th><th>Service</th><th>Customer</th><th>City</th><th>Status</th><th>Amount</th><th>Payment</th><th>ETA</th><th>PayU Recovery</th></tr></thead>
          <tbody>
            {visibleBookings.map((booking) => (
              <tr key={booking._id} className="border-b">
                <td className="p-3"><Link className="text-brand-orange underline" href={`/admin/bookings/${booking._id}`}>#{booking.bookingId}</Link></td>
                <td>{booking.service?.name || '—'}</td>
                <td>{booking.customer?.name || '—'}</td>
                <td>{bookingCity(booking) || '—'}</td>
                <td><Badge status={booking.status}>{booking.status}</Badge></td>
                <td className="font-semibold">{formatCurrency(booking.estimatedAmount || 0)}</td>
                <td>{booking.paymentStatus || '—'}</td>
                <td>{booking.etaMinutes != null ? `${booking.etaMinutes} min` : '—'}</td>
                <td><button type="button" onClick={() => reconcilePayment(booking.bookingId)} className="rounded-lg bg-brand-navy px-3 py-2 text-xs font-semibold text-white hover:opacity-90">Verify PayU</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
