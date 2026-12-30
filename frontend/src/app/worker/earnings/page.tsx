'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { IndianRupee, TrendingUp, Wallet, Calendar, ArrowDownToLine } from 'lucide-react';

interface Transaction { _id: string; description?: string; date?: string; amount?: number; type?: string; status?: string; }
interface Payout { _id: string; payoutId: string; amount: number; status: string; requestedAt: string; rejectionReason?: string; }

export default function WorkerEarningsPage() {
  const [earnings, setEarnings] = useState({ total: 0, today: 0, thisWeek: 0, thisMonth: 0 });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [balance, setBalance] = useState(0);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('bank');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    const [earningRes, payoutRes] = await Promise.all([api.get('/workers/earnings'), api.get('/workers/me/payouts')]);
    setEarnings(earningRes.data.earnings || { total: 0, today: 0, thisWeek: 0, thisMonth: 0 });
    setTransactions(earningRes.data.transactions || []);
    setPayouts(payoutRes.data.data?.payouts || []);
    setBalance(Number(payoutRes.data.data?.wallet?.balance || earningRes.data.walletBalance || 0));
  };

  useEffect(() => { load().catch(() => toast.error('Could not load worker wallet.')).finally(() => setLoading(false)); }, []);

  const requestPayout = async () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 1 || value > balance) { toast.error('Enter an amount within your available wallet balance.'); return; }
    setSubmitting(true);
    try {
      await api.post('/workers/me/payouts', { amount: value, method });
      toast.success('Payout request submitted for Admin review.');
      setAmount('');
      await load();
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message || 'Payout request failed.');
    } finally { setSubmitting(false); }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading earnings...</p>;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div><h2 className="text-2xl font-bold text-brand-navy">Worker Wallet & Earnings</h2><p className="text-sm text-slate-500">Track credited earnings and request a bank/UPI payout.</p></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <EarningCard label="Available Wallet" amount={balance} icon={<Wallet className="h-5 w-5 text-white" />} color="bg-brand-navy" />
        <EarningCard label="Total Earnings" amount={earnings.total} icon={<IndianRupee className="h-5 w-5 text-white" />} color="bg-green-600" />
        <EarningCard label="This Week" amount={earnings.thisWeek} icon={<Calendar className="h-5 w-5 text-white" />} color="bg-blue-600" />
        <EarningCard label="This Month" amount={earnings.thisMonth} icon={<TrendingUp className="h-5 w-5 text-white" />} color="bg-brand-orange" />
      </div>
      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2"><ArrowDownToLine className="h-5 w-5 text-brand-orange" /><h3 className="font-semibold text-brand-navy">Request payout</h3></div>
        <p className="text-sm text-slate-500">Payout is available after Admin verifies your bank/UPI details. The requested amount is reserved until Admin releases or rejects it.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <input type="number" min="1" max={balance} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (₹)" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm"><option value="bank">Bank transfer</option><option value="upi">UPI</option></select>
          <Button onClick={requestPayout} disabled={submitting || balance < 1}>{submitting ? 'Submitting...' : 'Request payout'}</Button>
        </div>
        <p className="text-xs text-slate-500">Add/update payout details in My Profile. Minimum payout ₹1.</p>
      </Card>
      <Card className="p-6"><h3 className="font-semibold text-brand-navy">Payout history</h3><div className="mt-3 space-y-2">{payouts.map((p) => <div key={p._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-sm"><div><p className="font-semibold">{p.payoutId}</p><p className="text-xs text-slate-500">{new Date(p.requestedAt).toLocaleDateString('en-IN')}</p>{p.rejectionReason && <p className="text-xs text-red-600">{p.rejectionReason}</p>}</div><div className="text-right"><p className="font-semibold">₹{p.amount.toLocaleString('en-IN')}</p><span className="text-xs capitalize text-slate-500">{p.status}</span></div></div>)}{payouts.length === 0 && <p className="py-5 text-center text-sm text-slate-500">No payout requests yet.</p>}</div></Card>
      <Card className="p-6"><h3 className="font-semibold text-brand-navy">Recent wallet transactions</h3><div className="mt-4 space-y-3">{transactions.map((tx) => <div key={tx._id} className="flex items-center justify-between rounded-lg border p-3"><div><p className="text-sm font-medium">{tx.description || tx.type || 'Wallet transaction'}</p><p className="text-xs text-slate-500">{tx.date ? new Date(tx.date).toLocaleDateString('en-IN') : 'N/A'} · {tx.status || 'recorded'}</p></div><span className="font-semibold text-green-600">₹{tx.amount || 0}</span></div>)}{transactions.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No transactions yet.</p>}</div></Card>
    </div>
  );
}

function EarningCard({ label, amount, icon, color }: { label: string; amount: number; icon: React.ReactNode; color: string }) {
  return <Card className={color + ' p-5 text-white'}><div className="flex items-center justify-between"><div><p className="text-xs opacity-80">{label}</p><p className="mt-1 text-2xl font-bold">₹{amount.toLocaleString('en-IN')}</p></div><div className="rounded-lg bg-white/20 p-2">{icon}</div></div></Card>;
}
