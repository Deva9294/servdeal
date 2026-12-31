'use client';

import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader } from '@/components/dashboard/PageHeader';
import api from '@/lib/api';
import { formatCurrency } from '@/lib/utils';

type ProviderSettlement = {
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
  paidAt?: string;
  createdAt: string;
};

export default function ProviderSettlementsPage() {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['provider-settlements'],
    queryFn: async () => (await api.get('/providers/me/settlements')).data.data as ProviderSettlement[],
  });

  const paid = data.filter((row) => row.status === 'paid').reduce((sum, row) => sum + (row.providerPayable || 0), 0);
  const pending = data.filter((row) => row.status === 'pending_approval' || row.status === 'approved').reduce((sum, row) => sum + (row.providerPayable || 0), 0);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title="My Settlements" description="Completed bookings se calculate ki gayi provider payable amount aur payout status." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5"><p className="text-sm text-slate-500">Recorded payouts</p><p className="mt-2 text-2xl font-bold text-green-700">{formatCurrency(paid)}</p></Card>
        <Card className="p-5"><p className="text-sm text-slate-500">Pending / approved payable</p><p className="mt-2 text-2xl font-bold text-brand-navy">{formatCurrency(pending)}</p></Card>
      </div>
      {isLoading ? <Skeleton className="h-40" /> : error ? <Card className="p-5 text-sm text-red-600">Settlement history load nahi ho payi. Please retry.</Card> : data.length === 0 ? <Card className="p-8 text-center text-sm text-slate-500">Abhi koi settlement record nahi hai. Eligible completed booking admin settlement generate karne ke baad yahan dikhegi.</Card> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-3">Date / Booking</th><th className="p-3 text-right">Net collected</th><th className="p-3 text-right">Commission + GST</th><th className="p-3 text-right">Your payable</th><th className="p-3">Status / Reference</th></tr></thead>
            <tbody>{data.map((row) => <tr key={row._id} className="border-t border-slate-100">
              <td className="p-3"><p className="font-medium">{new Date(row.createdAt).toLocaleDateString('en-IN')}</p><p className="text-xs text-slate-500">ID: {row._id.slice(-8)}</p></td>
              <td className="p-3 text-right">{formatCurrency(row.netCollected || 0)}<p className="text-xs text-slate-400">Refund: {formatCurrency(row.refundedAmount || 0)}</p></td>
              <td className="p-3 text-right">{formatCurrency(row.totalPlatformDeduction || 0)}</td>
              <td className="p-3 text-right font-semibold">{formatCurrency(row.providerPayable || 0)}</td>
              <td className="p-3"><Badge status={row.status}>{row.status.replaceAll('_',' ')}</Badge>{row.payoutReference ? <p className="mt-1 text-xs text-slate-500">Ref: {row.payoutReference}</p> : null}</td>
            </tr>)}</tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-slate-500">Settlement approval and actual bank/UPI payout are handled by ServDeal admin. This page is a read-only ledger.</p>
    </div>
  );
}
