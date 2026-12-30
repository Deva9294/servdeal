'use client';

import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import api from '@/lib/api';
import { Coins, Gift, Sparkles, Wallet, ArrowDownLeft } from 'lucide-react';

interface DealCoinTransaction {
  _id: string;
  transactionId: string;
  coins: number;
  type: 'credit' | 'debit' | 'refund';
  description: string;
  createdAt: string;
  booking?: { bookingId?: string; category?: string };
}
interface DealCoinData {
  totalCoins: number;
  walletCreditValue: number;
  coinsPer100Rupees: number;
  walletConversion: string;
  transactions: DealCoinTransaction[];
}

export default function DealCoinsPage() {
  const { data, isLoading, isError } = useQuery<DealCoinData>({
    queryKey: ['deal-coins'],
    queryFn: async () => {
      const response = await api.get('/deal-coins/me');
      return response.data.data;
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Deal Coins" description="Earn reward coins when your ServDeal bookings are completed and fully paid." />

      <Card className="relative overflow-hidden bg-gradient-to-br from-brand-navy via-blue-900 to-slate-900 p-6 text-white sm:p-8">
        <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-white/5" />
        <div className="relative">
          <div className="flex items-center gap-2 text-white/75"><Coins className="h-5 w-5" /><span className="text-sm font-medium">Your Deal Coins</span></div>
          <div className="mt-3 flex items-baseline gap-3">
            {isLoading ? <Skeleton className="h-12 w-36 bg-white/20" /> : <p className="text-5xl font-extrabold tracking-tight">{(data?.totalCoins || 0).toLocaleString('en-IN')}</p>}
            <span className="text-sm text-white/70">coins</span>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <span className="rounded-full bg-white/10 px-3 py-1.5 text-sm">Value: ₹{Number(data?.walletCreditValue || 0).toFixed(2)}</span>
            <span className="rounded-full bg-white/10 px-3 py-1.5 text-sm">100 coins = ₹1</span>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="flex items-start gap-3 p-5">
          <div className="rounded-xl bg-orange-50 p-3 text-brand-orange"><Gift className="h-6 w-6" /></div>
          <div><h2 className="font-semibold text-brand-navy">Earn on every booking</h2><p className="mt-1 text-sm text-slate-600">Get 10 Deal Coins for every ₹100 of eligible completed booking value.</p></div>
        </Card>
        <Card className="flex items-start gap-3 p-5">
          <div className="rounded-xl bg-green-50 p-3 text-green-600"><Wallet className="h-6 w-6" /></div>
          <div><h2 className="font-semibold text-brand-navy">Wallet conversion value</h2><p className="mt-1 text-sm text-slate-600">100 coins = ₹1. Redeem from eligible bookings: minimum 1,000 coins, up to 20% of the payable amount.</p></div>
        </Card>
      </div>

      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 font-semibold text-brand-navy"><ArrowDownLeft className="h-5 w-5 text-green-600" /> Deal Coins ledger</h2>
        {isLoading ? <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-16" /></div> : isError ? (
          <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">Deal Coins could not be loaded. Please refresh and try again.</p>
        ) : !data?.transactions?.length ? (
          <div className="py-10 text-center"><Sparkles className="mx-auto h-9 w-9 text-slate-300" /><p className="mt-3 font-medium text-slate-700">Your first Deal Coins are waiting</p><p className="mt-1 text-sm text-slate-500">Complete and fully pay a ServDeal booking to start earning.</p></div>
        ) : (
          <div className="space-y-3">
            {data.transactions.map((transaction) => (
              <div key={transaction._id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-4">
                <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{transaction.description || 'Booking reward'}</p><p className="mt-1 text-xs text-slate-500">{transaction.booking?.bookingId || transaction.transactionId} · {new Date(transaction.createdAt).toLocaleDateString('en-IN')}</p></div>
                <span className={`shrink-0 font-bold ${transaction.type === "debit" ? "text-orange-600" : "text-green-600"}`}>{transaction.type === "debit" ? "−" : "+"}{transaction.coins} coins</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
