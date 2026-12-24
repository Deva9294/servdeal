'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import { Wallet, TrendingUp, Clock, Calendar, Landmark, ShieldCheck } from 'lucide-react';

interface Transaction {
  _id: string;
  type: string;
  status: string;
  amount: number;
  description: string;
  createdAt: string;
}

export default function ProviderEarningsPage() {
  const { data: wallet, isLoading } = useQuery({
    queryKey: ['wallet'],
    queryFn: async () => {
      const res = await api.get('/payments/wallet');
      return res.data.data;
    },
  });

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [txLoading, setTxLoading] = useState(true);
  const [bankLoading, setBankLoading] = useState(true);
  const [bankSaving, setBankSaving] = useState(false);
  const [bankSaved, setBankSaved] = useState(false);
  const [bankForm, setBankForm] = useState({ accountName: '', accountNumber: '', ifsc: '', upiId: '' });
  const [maskedAccount, setMaskedAccount] = useState('');

  useEffect(() => {
    fetchTransactions();
  }, []);

  useEffect(() => {
    api.get('/providers/me').then(({ data }) => {
      const bank = data.data?.bankDetails || {};
      setBankForm({ accountName: bank.accountName || '', accountNumber: '', ifsc: bank.ifsc || '', upiId: bank.upiId || '' });
      setMaskedAccount(bank.accountNumber || '');
      setBankSaved(Boolean(bank.accountNumber));
    }).catch(() => {}).finally(() => setBankLoading(false));
  }, []);

  const saveBankDetails = async () => {
    setBankSaving(true);
    try {
      const { data } = await api.patch('/providers/me', { bankDetails: bankForm });
      setMaskedAccount(data.data?.bankDetails?.accountNumber || '');
      setBankForm((current) => ({ ...current, accountNumber: '' }));
      setBankSaved(true);
      window.alert('Bank details saved. Account number is masked for your safety.');
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      window.alert(message || 'Could not save bank details. Please check the details and try again.');
    } finally { setBankSaving(false); }
  };

  const fetchTransactions = async () => {
    try {
      const { data } = await api.get('/payments/wallet/transactions');
      setTransactions(data.data?.transactions || []);
    } catch {
      // ignore
    } finally {
      setTxLoading(false);
    }
  };

  const balance = wallet?.balance || 0;
  const thisMonth = transactions
    .filter((t) => t.status === 'success' && t.type === 'credit' && new Date(t.createdAt).getMonth() === new Date().getMonth() && new Date(t.createdAt).getFullYear() === new Date().getFullYear())
    .reduce((sum, t) => sum + t.amount, 0);
  const pending = wallet?.pendingBalance || 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Earnings Dashboard" description="Track wallet balance and recorded transactions" />

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100"><Wallet className="h-5 w-5 text-green-600" /></div>
              <div>
                <p className="text-sm text-slate-500">Wallet Balance</p>
                <p className="text-2xl font-bold text-brand-navy">{formatCurrency(balance)}</p>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-orange/10"><TrendingUp className="h-5 w-5 text-brand-orange" /></div>
              <div>
                <p className="text-sm text-slate-500">Credits This Month</p>
                <p className="text-2xl font-bold text-brand-navy">{formatCurrency(thisMonth)}</p>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100"><Clock className="h-5 w-5 text-blue-600" /></div>
              <div>
                <p className="text-sm text-slate-500">Pending Payout</p>
                <p className="text-2xl font-bold text-brand-navy">{formatCurrency(pending)}</p>
              </div>
            </div>
          </Card>
        </div>
      )}

      <Card className="p-5">
        <h3 className="mb-4 font-bold text-brand-navy flex items-center gap-2"><Calendar className="h-4 w-4" /> Recent Transactions</h3>
        {txLoading ? (
          <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
        ) : transactions.length === 0 ? (
          <div className="py-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-orange-50 mb-3">
              <Wallet className="h-8 w-8 text-brand-orange" />
            </div>
            <p className="text-sm font-semibold text-brand-navy">No transactions yet</p>
            <p className="text-xs text-slate-500 mt-1">Complete jobs to see earnings here</p>
          </div>
        ) : (
          <div className="space-y-2">
            {transactions.slice(0, 10).map((tx) => (
              <div key={tx._id} className="flex items-center justify-between rounded-lg border p-3 hover:bg-slate-50">
                <div>
                  <p className="text-sm font-medium text-brand-navy">{tx.description}</p>
                  <p className="text-xs text-slate-500">{new Date(tx.createdAt).toLocaleDateString()}</p>
                </div>
                <div className={`flex items-center gap-1 font-bold ${tx.amount >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                  {tx.amount >= 0 ? '+' : ''}{formatCurrency(tx.amount)}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-3"><Landmark className="h-5 w-5 text-brand-orange" /><div><h3 className="font-bold text-brand-navy">Provider Bank Details</h3><p className="text-sm text-slate-500">Add the account where ServDeal can send your completed-job payouts.</p></div></div>
        {bankLoading ? <Skeleton className="h-24" /> : (
          <>
            {bankSaved && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-700 flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Saved account: {maskedAccount}. Full account number is never shown here.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">Account holder name<input value={bankForm.accountName} onChange={e => setBankForm(v => ({...v,accountName:e.target.value}))} maxLength={100} className="mt-1 w-full rounded-lg border p-3" placeholder="As printed on bank account" /></label>
              <label className="text-sm font-medium text-slate-700">Account number<input type="password" inputMode="numeric" autoComplete="off" value={bankForm.accountNumber} onChange={e => setBankForm(v => ({...v,accountNumber:e.target.value.replace(/\D/g,'').slice(0,18)}))} className="mt-1 w-full rounded-lg border p-3" placeholder={bankSaved ? 'Enter only to change account' : '9–18 digit account number'} /></label>
              <label className="text-sm font-medium text-slate-700">IFSC code<input value={bankForm.ifsc} onChange={e => setBankForm(v => ({...v,ifsc:e.target.value.toUpperCase().slice(0,11)}))} maxLength={11} className="mt-1 w-full rounded-lg border p-3 uppercase" placeholder="e.g. SBIN0001234" /></label>
              <label className="text-sm font-medium text-slate-700">UPI ID (optional)<input value={bankForm.upiId} onChange={e => setBankForm(v => ({...v,upiId:e.target.value}))} className="mt-1 w-full rounded-lg border p-3" placeholder="name@bank" /></label>
            </div>
            <p className="text-xs text-slate-500">Use your own verified bank account. Admin may verify payout details before releasing settlements. Never share OTP, UPI PIN or card PIN.</p>
            <Button onClick={saveBankDetails} disabled={bankSaving || !bankForm.accountName.trim() || !bankForm.ifsc.trim() || (!bankSaved && !bankForm.accountNumber.trim())}>{bankSaving ? 'Saving…' : bankSaved ? 'Update Bank Details' : 'Save Bank Details'}</Button>
          </>
        )}
      </Card>
    </div>
  );
}
