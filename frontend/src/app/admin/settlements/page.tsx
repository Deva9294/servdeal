'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import api from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import toast from 'react-hot-toast';
import { RefreshCw, CheckCircle, XCircle, IndianRupee } from 'lucide-react';

type Settlement = {
  _id: string;
  status: 'pending_approval' | 'approved' | 'paid' | 'rejected';
  grossCollectedAmount: number;
  refundedAmount: number;
  netCollectedAmount: number;
  platformCommissionAmount: number;
  commissionGstAmount: number;
  providerPayableAmount: number;
  payoutReference?: string;
  provider?: { fullName?: string; shopName?: string; user?: { name?: string } };
  booking?: { bookingId?: string };
  createdAt: string;
};

export default function AdminSettlementsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('all');
  const [busy, setBusy] = useState<string | null>(null);
  const { data = [], isLoading, refetch } = useQuery({
    queryKey: ['admin-settlements', status],
    queryFn: async () => (await api.get('/admin/settlements', { params: { status, limit: 100 } })).data.data as Settlement[],
  });

  const act = async (row: Settlement, action: 'approve' | 'reject' | 'mark-paid') => {
    let body: Record<string, string> = {};
    if (action === 'reject') {
      const notes = window.prompt('Rejection reason (minimum 5 characters):');
      if (!notes || notes.trim().length < 5) return;
      body = { notes: notes.trim() };
    }
    if (action === 'mark-paid') {
      const payoutReference = window.prompt('Enter manual bank/UPI payout reference:');
      if (!payoutReference || payoutReference.trim().length < 4) return;
      body = { payoutReference: payoutReference.trim() };
    }
    setBusy(row._id);
    try {
      await api.patch(`/admin/settlements/${row._id}/${action}`, body);
      toast.success(action === 'mark-paid' ? 'Payout reference recorded' : action === 'approve' ? 'Settlement approved' : 'Settlement rejected');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-settlements'] }),
        qc.invalidateQueries({ queryKey: ['admin-settlements-summary'] }),
      ]);
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast.error(message || 'Settlement action failed');
    } finally { setBusy(null); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold text-brand-navy">Provider Settlements</h1><p className="mt-1 text-sm text-slate-500">Review eligible provider balances, approve/reject and record manual payout references.</p></div>
        <button onClick={() => refetch()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><RefreshCw className="h-4 w-4" /> Refresh</button>
      </div>
      <Card className="p-4"><label className="text-sm text-slate-600">Settlement status <select value={status} onChange={(e) => setStatus(e.target.value)} className="ml-2 rounded-lg border border-slate-300 bg-white px-3 py-2"><option value="all">All</option><option value="pending_approval">Pending approval</option><option value="approved">Approved</option><option value="paid">Paid</option><option value="rejected">Rejected</option></select></label></Card>
      {isLoading ? <Skeleton className="h-48" /> : data.length === 0 ? <Card className="p-8 text-center text-sm text-slate-500">No settlement records found. Eligible bookings can be added from the booking settlement action.</Card> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-3">Booking / Provider</th><th className="p-3 text-right">Net collected</th><th className="p-3 text-right">Commission + GST</th><th className="p-3 text-right">Provider payable</th><th className="p-3">Status</th><th className="p-3">Action</th></tr></thead>
            <tbody>{data.map((row) => <tr key={row._id} className="border-t border-slate-100 align-top">
              <td className="p-3"><p className="font-semibold">{row.booking?.bookingId || row._id.slice(-8)}</p><p className="text-xs text-slate-500">{row.provider?.shopName || row.provider?.fullName || row.provider?.user?.name || 'Provider'}</p></td>
              <td className="p-3 text-right">{formatCurrency(row.netCollectedAmount || 0)}<p className="text-xs text-slate-400">Refunded: {formatCurrency(row.refundedAmount || 0)}</p></td>
              <td className="p-3 text-right">{formatCurrency((row.platformCommissionAmount || 0) + (row.commissionGstAmount || 0))}</td>
              <td className="p-3 text-right font-semibold">{formatCurrency(row.providerPayableAmount || 0)}</td>
              <td className="p-3"><Badge status={row.status}>{row.status.replaceAll('_',' ')}</Badge>{row.payoutReference ? <p className="mt-1 text-xs text-slate-500">Ref: {row.payoutReference}</p> : null}</td>
              <td className="p-3"><div className="flex flex-wrap gap-2">
                {row.status === 'pending_approval' ? <><button disabled={busy===row._id} onClick={() => act(row,'approve')} className="inline-flex items-center gap-1 rounded-md bg-green-600 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><CheckCircle className="h-3 w-3"/> Approve</button><button disabled={busy===row._id} onClick={() => act(row,'reject')} className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><XCircle className="h-3 w-3"/> Reject</button></> : null}
                {row.status === 'approved' ? <button disabled={busy===row._id} onClick={() => act(row,'mark-paid')} className="inline-flex items-center gap-1 rounded-md bg-brand-navy px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><IndianRupee className="h-3 w-3"/> Record paid</button> : null}
              </div></td>
            </tr>)}</tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-slate-500">“Record paid” only saves the bank/UPI reference and admin audit trail. It does not send money or initiate a bank transfer.</p>
    </div>
  );
}
