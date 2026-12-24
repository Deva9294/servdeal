'use client';

import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import Link from 'next/link';

type Settlement = {
  _id: string;
  status: 'pending_approval' | 'approved' | 'paid' | 'rejected';
  netCollectedAmount?: number;
  platformCommissionAmount?: number;
  commissionGstAmount?: number;
  providerPayableAmount?: number;
};

export default function AdminEarningsPage() {
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: async () => (await api.get('/admin/dashboard')).data.data,
  });
  const { data: settlements = [], isLoading: settlementsLoading } = useQuery({
    queryKey: ['admin-settlements-summary'],
    queryFn: async () => (await api.get('/admin/settlements', { params: { limit: 100, status: 'all' } })).data.data as Settlement[],
  });

  const commission = settlements.reduce((sum, row) => sum + (row.platformCommissionAmount || 0), 0);
  const commissionGst = settlements.reduce((sum, row) => sum + (row.commissionGstAmount || 0), 0);
  const payable = settlements.filter((row) => row.status !== 'rejected').reduce((sum, row) => sum + (row.providerPayableAmount || 0), 0);
  const paid = settlements.filter((row) => row.status === 'paid').reduce((sum, row) => sum + (row.providerPayableAmount || 0), 0);
  const pending = settlements.filter((row) => row.status === 'pending_approval' || row.status === 'approved').reduce((sum, row) => sum + (row.providerPayableAmount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold text-brand-navy">Earnings & Settlements</h1><p className="mt-1 text-sm text-slate-500">Amounts below are based on saved settlement ledger records, not an estimated commission percentage.</p></div>
        <Link href="/admin/settlements" className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white">Manage Settlements</Link>
      </div>
      {statsLoading || settlementsLoading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({length:4}).map((_,i)=><Skeleton key={i} className="h-28" />)}</div> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="p-5"><p className="text-sm text-slate-500">Total paid payment records</p><p className="mt-2 text-2xl font-bold">{formatCurrency(stats?.totalEarnings || 0)}</p></Card>
          <Card className="p-5"><p className="text-sm text-slate-500">Recorded platform commission</p><p className="mt-2 text-2xl font-bold">{formatCurrency(commission)}</p><p className="text-xs text-slate-500">GST on commission: {formatCurrency(commissionGst)}</p></Card>
          <Card className="p-5"><p className="text-sm text-slate-500">Provider payable (ledger)</p><p className="mt-2 text-2xl font-bold">{formatCurrency(payable)}</p></Card>
          <Card className="p-5"><p className="text-sm text-slate-500">Paid / awaiting payout</p><p className="mt-2 text-2xl font-bold">{formatCurrency(paid)}</p><p className="text-xs text-slate-500">Awaiting action: {formatCurrency(pending)}</p></Card>
        </div>
      )}
      <Card className="p-5">
        <h2 className="font-semibold text-brand-navy">Settlement ledger snapshot</h2>
        <p className="mt-1 text-sm text-slate-500">Settlement is created only for eligible completed and fully collected bookings. No automatic bank transfer is initiated.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          {(['pending_approval','approved','paid','rejected'] as const).map((status) => <div key={status} className="rounded-xl border border-slate-200 p-3"><p className="text-xs text-slate-500 capitalize">{status.replaceAll('_',' ')}</p><p className="mt-1 text-xl font-bold">{settlements.filter((row) => row.status === status).length}</p></div>)}
        </div>
      </Card>
    </div>
  );
}
