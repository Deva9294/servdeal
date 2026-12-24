'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { Wallet, TrendingUp, Clock, Receipt } from 'lucide-react';

interface Settlement {
  _id: string;
  status: 'pending_approval' | 'approved' | 'paid' | 'rejected';
  grossCollected: number;
  refundedAmount: number;
  netCollected: number;
  platformCommission: number;
  gstOnCommission: number;
  totalPlatformDeduction: number;
  providerPayable: number;
  payoutReference?: string;
  createdAt: string;
}

export default function ProviderEarningsPage() {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['provider-settlements'],
    queryFn: async () => (await api.get('/providers/me/settlements')).data.data as Settlement[],
  });
  const totalNet = data.reduce((sum, row) => sum + (row.netCollected || 0), 0);
  const paid = data.filter((row) => row.status === 'paid').reduce((sum, row) => sum + (row.providerPayable || 0), 0);
  const awaiting = data.filter((row) => ['pending_approval', 'approved'].includes(row.status)).reduce((sum, row) => sum + (row.providerPayable || 0), 0);
  const totalCommission = data.reduce((sum, row) => sum + (row.totalPlatformDeduction || 0), 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><PageHeader title="Earnings Dashboard" description="Your completed-booking collection and payout status from the settlement ledger." /><Link href="/provider/settlements" className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white">Settlement details</Link></div>
      {error ? <Card className="p-5 text-sm text-red-600">Settlement earnings could not be loaded. Please refresh or contact support.</Card> : null}
      {isLoading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[1,2,3,4].map((n) => <Skeleton key={n} className="h-28" />)}</div> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="p-5"><Receipt className="h-5 w-5 text-brand-orange" /><p className="mt-2 text-2xl font-bold text-brand-navy">{formatCurrency(totalNet)}</p><p className="text-sm text-slate-500">Net collected on eligible bookings</p></Card>
          <Card className="p-5"><TrendingUp className="h-5 w-5 text-green-600" /><p className="mt-2 text-2xl font-bold text-brand-navy">{formatCurrency(paid)}</p><p className="text-sm text-slate-500">Payouts recorded as paid</p></Card>
          <Card className="p-5"><Clock className="h-5 w-5 text-amber-600" /><p className="mt-2 text-2xl font-bold text-brand-navy">{formatCurrency(awaiting)}</p><p className="text-sm text-slate-500">Pending approval / payout</p></Card>
          <Card className="p-5"><Wallet className="h-5 w-5 text-brand-navy" /><p className="mt-2 text-2xl font-bold text-brand-navy">{formatCurrency(totalCommission)}</p><p className="text-sm text-slate-500">Platform commission + GST</p></Card>
        </div>
      )}
      <Card className="overflow-x-auto p-0">
        <div className="border-b p-4"><h2 className="font-semibold text-brand-navy">Settlement history</h2><p className="text-xs text-slate-500">Only admin-approved payout records are counted as paid. This screen does not initiate withdrawals.</p></div>
        {isLoading ? <div className="p-5"><Skeleton className="h-32" /></div> : data.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">No settlement records yet. Your eligible completed bookings will appear after admin generates a settlement.</p> : <table className="w-full min-w-[760px] text-sm"><thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-3">Date</th><th className="p-3 text-right">Net collected</th><th className="p-3 text-right">Commission + GST</th><th className="p-3 text-right">Your payable</th><th className="p-3">Status</th></tr></thead><tbody>{data.map((row) => <tr key={row._id} className="border-t border-slate-100"><td className="p-3">{new Date(row.createdAt).toLocaleDateString('en-IN')}</td><td className="p-3 text-right">{formatCurrency(row.netCollected || 0)}<p className="text-xs text-slate-400">Refund: {formatCurrency(row.refundedAmount || 0)}</p></td><td className="p-3 text-right">{formatCurrency(row.totalPlatformDeduction || 0)}</td><td className="p-3 text-right font-semibold">{formatCurrency(row.providerPayable || 0)}</td><td className="p-3"><Badge status={row.status}>{row.status.replaceAll('_', ' ')}</Badge>{row.payoutReference && <p className="text-xs text-slate-500">Ref: {row.payoutReference}</p>}</td></tr>)}</tbody></table>}
      </Card>
    </div>
  );
}
