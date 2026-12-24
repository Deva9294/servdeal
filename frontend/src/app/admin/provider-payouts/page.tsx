'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/lib/utils';
import api from '@/lib/api';
import { RefreshCw, Wallet, CheckCircle2, XCircle } from 'lucide-react';

type Payout = {
  _id: string; payoutId: string; amount: number; status: 'pending'|'released'|'rejected';
  payoutMethod: 'bank'|'upi'; destination?: { accountName?: string; accountNumber?: string; accountLast4?: string; accountNumber?: string; ifsc?: string; upiId?: string };
  user?: { name?: string; phone?: string }; provider?: { fullName?: string; shopName?: string };
  requestedAt: string; payoutReference?: string; rejectionReason?: string;
};

export default function AdminProviderPayoutsPage() {
  const [items, setItems] = useState<Payout[]>([]);
  const [status, setStatus] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string>('');

  const load = useCallback(async () => {
    setLoading(true);
    try { const { data } = await api.get('/admin/provider-payouts', { params: { status } }); setItems(data.data || []); }
    catch (e: unknown) { const message=(e as {response?:{data?:{message?:string}}})?.response?.data?.message; window.alert(message || 'Could not load provider payouts.'); }
    finally { setLoading(false); }
  }, [status]);

  useEffect(() => { load(); }, [load]);

  const release = async (p: Payout) => {
    const reference = window.prompt('Enter the actual bank UTR / UPI transaction reference after completing the transfer:');
    if (!reference) return;
    if (reference.trim().length < 4) { window.alert('Enter a valid UTR/reference.'); return; }
    setBusy(p._id);
    try { await api.patch(`/admin/provider-payouts/${p._id}/release`, { payoutReference: reference.trim() }); await load(); window.alert('Payout marked successful. Provider wallet reservation has been settled.'); }
    catch (e: unknown) { const message=(e as {response?:{data?:{message?:string}}})?.response?.data?.message; window.alert(message || 'Could not release payout.'); }
    finally { setBusy(''); }
  };

  const reject = async (p: Payout) => {
    const reason = window.prompt('Rejection reason (provider wallet will be refunded):');
    if (!reason) return;
    if (reason.trim().length < 5) { window.alert('Reason must be at least 5 characters.'); return; }
    setBusy(p._id);
    try { await api.patch(`/admin/provider-payouts/${p._id}/reject`, { reason: reason.trim() }); await load(); window.alert('Payout rejected; amount returned to provider wallet.'); }
    catch (e: unknown) { const message=(e as {response?:{data?:{message?:string}}})?.response?.data?.message; window.alert(message || 'Could not reject payout.'); }
    finally { setBusy(''); }
  };

  return <div className="mx-auto max-w-6xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-brand-navy">Provider Payouts</h1><p className="text-sm text-slate-500">Verify payout destination, complete bank/UPI transfer, then record its UTR to release.</p></div><Button onClick={load} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button></div>
    <div className="flex flex-wrap gap-2">{['pending','released','rejected','all'].map(v=><button key={v} onClick={()=>setStatus(v)} className={`rounded-lg border px-4 py-2 text-sm font-semibold capitalize ${status===v?'border-brand-navy bg-brand-navy text-white':'bg-white text-slate-600'}`}>{v==='released'?'Successful':v}</button>)}</div>
    {loading ? <Card className="p-8 text-center text-slate-500">Loading payout requests…</Card> : items.length===0 ? <Card className="p-8 text-center"><Wallet className="mx-auto mb-2 h-8 w-8 text-slate-400"/><p className="font-semibold">No payout requests</p></Card> : <div className="space-y-3">{items.map(p=><Card key={p._id} className="space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold text-brand-navy">{p.provider?.shopName || p.provider?.fullName || p.user?.name || 'Provider'}</p><p className="text-xs text-slate-500">{p.user?.phone || ''} · {p.payoutId}</p><p className="mt-1 text-xs text-slate-500">Requested: {new Date(p.requestedAt).toLocaleString()}</p></div><div className="text-right"><p className="text-xl font-bold">{formatCurrency(p.amount)}</p><p className={`text-xs font-bold uppercase ${p.status==='released'?'text-green-600':p.status==='rejected'?'text-red-600':'text-amber-600'}`}>{p.status==='released'?'Payment Successful':p.status}</p></div></div>
      <div className="rounded-lg bg-slate-50 p-3 text-sm"><p className="font-semibold">{p.payoutMethod==='upi'?'UPI payout':'Bank transfer'}</p>{p.payoutMethod==='upi'?<p>UPI ID: {p.destination?.upiId || 'Not available'}</p>:<><p>Account holder: {p.destination?.accountName || '—'}</p><p>Account number: {p.destination?.accountNumber || `••••••${p.destination?.accountLast4 || ''}`}</p><p>IFSC: {p.destination?.ifsc || '—'}</p></>}{p.payoutReference&&<p className="mt-1 text-xs">UTR: {p.payoutReference}</p>}{p.rejectionReason&&<p className="mt-1 text-xs text-red-600">Reason: {p.rejectionReason}</p>}</div>
      {p.status==='pending'&&<div className="flex flex-wrap gap-2"><Button onClick={()=>release(p)} disabled={!!busy}><CheckCircle2 className="mr-2 h-4 w-4"/>{busy===p._id?'Processing…':'Confirm Transfer & Release'}</Button><Button variant="outline" onClick={()=>reject(p)} disabled={!!busy}><XCircle className="mr-2 h-4 w-4"/>Reject & Refund Wallet</Button></div>}
    </Card>)}</div>}
    <p className="text-xs text-slate-500">Important: ServDeal records the settlement only. Admin must make the actual bank/UPI transfer outside this screen before confirming release. Do not mark a request successful before money is sent.</p>
  </div>;
}
