'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import { SERVICES } from '@/data/services';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { ChevronRight, Trash2 } from 'lucide-react';

const tabs = ['all', 'upcoming', 'ongoing', 'completed', 'cancelled'] as const;

export default function BookingsPage() {
  const [tab, setTab] = useState<string>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const handleDelete = async (bookingId: string) => {
    if (!window.confirm('Remove this failed/incomplete booking from your history? Payment and audit records will be retained.')) return;
    setDeletingId(bookingId);
    try {
      await api.delete(`/bookings/${bookingId}/customer-history`);
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
    } catch (error: any) {
      window.alert(error?.response?.data?.message || 'Booking could not be removed. Please check its payment status.');
    } finally {
      setDeletingId(null);
    }
  };

  const { data: bookings, isLoading } = useQuery({
    queryKey: ['bookings', tab],
    queryFn: async () => {
      const res = await api.get(`/bookings/my${tab !== 'all' ? `?status=${tab}` : ''}`);
      return res.data.data;
    },
  });

  return (
    <div>
      <PageHeader title="My Bookings" description="View and manage all your service bookings" />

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
          {(bookings || []).map((b: { _id: string; bookingId: string; service: { name: string }; status: string; scheduledAt: string; address?: { city?: string }; estimatedAmount?: number; finalAmount?: number; paymentStatus?: string; advancePaymentStatus?: string }) => {
            const slug = SERVICES.find((s) => b.service?.name?.includes(s.name.split(' ')[0]))?.slug || 'electrician';
            const canRemove = ['pending', 'cancelled'].includes(b.status) && b.paymentStatus !== 'paid' && b.advancePaymentStatus !== 'paid';
            return (
              <Card key={b._id} className="flex flex-wrap items-center gap-4 p-4">
                <ServiceIcon name={SERVICES.find((s) => s.slug === slug)?.icon || 'Zap'} className="bg-amber-100" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{b.service?.name}</p>
                  <p className="text-xs text-slate-500">
                    #{b.bookingId} · {new Date(b.scheduledAt).toLocaleString('en-IN')} · {b.address?.city}
                  </p>
                </div>
                <Badge status={b.status}>{b.status}</Badge>
                <p className="font-bold">{formatCurrency(b.finalAmount ?? b.estimatedAmount ?? 0)}</p>
                <div className="flex gap-2">
                  {['on_the_way', 'arrived', 'in_progress'].includes(b.status) && (
                    <Link href="/dashboard/bookings/track"><Button size="sm" variant="secondary">Track</Button></Link>
                  )}
                  {b.status === 'completed' && <Link href={'/dashboard/bookings/' + b._id}><Button size="sm" variant="outline">Rate Service</Button></Link>}
                  {canRemove && <Button size="sm" variant="outline" disabled={deletingId === b._id} onClick={() => handleDelete(b._id)}><Trash2 className="mr-1 h-4 w-4" />{deletingId === b._id ? 'Removing…' : 'Delete'}</Button>}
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
