'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Gift, Copy, Users, Trophy, Wallet, TicketCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/api';
import { SkeletonPulse } from '@/components/ui/SkeletonCard';
import { EmptyState } from '@/components/ui/EmptyState';

interface Reward {
  _id: string;
  amount: number;
  trigger: 'signup' | 'first_booking' | 'first_payment';
  status: 'pending' | 'credited' | 'rejected';
  createdAt: string;
  referee?: { _id?: string; name?: string; avatar?: string; createdAt?: string };
}
interface ReferralData {
  totalReferrals: number;
  totalRewards: number;
  rewards: Reward[];
}

export default function ReferPage() {
  const { user } = useAuth();
  const code = user?.referralCode || '';
  const link = `${typeof window !== 'undefined' ? window.location.origin : 'https://servdeal.in'}/signup?ref=${encodeURIComponent(code)}`;
  const [data, setData] = useState<ReferralData | null>(null);
  const [loading, setLoading] = useState(true);
  const [claimCode, setClaimCode] = useState('');
  const [claiming, setClaiming] = useState(false);

  const fetchReferrals = async () => {
    try {
      const response = await api.get('/referrals/me');
      const payload = response.data || {};
      setData({
        totalReferrals: Number(payload.totalCount || 0),
        totalRewards: Number(payload.totalEarned || 0),
        rewards: Array.isArray(payload.rewards) ? payload.rewards : [],
      });
    } catch {
      toast.error('Could not load referral details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void fetchReferrals(); }, []);

  const referredPeople = useMemo(() => {
    const grouped = new Map<string, { id: string; name: string; createdAt: string; total: number; milestones: string[] }>();
    for (const reward of data?.rewards || []) {
      const id = reward.referee?._id || reward._id;
      const existing = grouped.get(id) || {
        id,
        name: reward.referee?.name || 'ServDeal member',
        createdAt: reward.referee?.createdAt || reward.createdAt,
        total: 0,
        milestones: [],
      };
      if (reward.status === 'credited') existing.total += Number(reward.amount || 0);
      existing.milestones.push(reward.trigger === 'signup' ? 'Signup' : 'First booking');
      grouped.set(id, existing);
    }
    return Array.from(grouped.values()).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [data?.rewards]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied!');
    } catch {
      toast.error('Unable to copy. Please copy it manually.');
    }
  };

  const applyReferral = async () => {
    const codeToApply = claimCode.trim().toUpperCase();
    if (!codeToApply) return toast.error('Enter a referral code');
    setClaiming(true);
    try {
      const response = await api.post('/referrals/claim', { code: codeToApply });
      toast.success(response.data?.message || 'Referral code applied successfully');
      setClaimCode('');
      await fetchReferrals();
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || 'Could not apply referral code');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Invite & Earn" description="Invite friends to ServDeal and earn wallet rewards at eligible milestones." />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="bg-gradient-to-br from-brand-orange to-orange-600 p-6 text-center text-white">
          <Gift className="mx-auto h-10 w-10" />
          <h2 className="mt-3 text-xl font-bold">₹50 + ₹100</h2>
          <p className="mt-1 text-sm text-white/90">Signup reward + first paid booking reward</p>
        </Card>
        <Card className="p-6 text-center">
          <Users className="mx-auto h-10 w-10 text-brand-orange" />
          <p className="mt-2 text-2xl font-bold text-brand-navy">{loading ? '—' : data?.totalReferrals || 0}</p>
          <p className="text-sm text-slate-500">Friends Joined</p>
        </Card>
        <Card className="p-6 text-center">
          <Wallet className="mx-auto h-10 w-10 text-green-500" />
          <p className="mt-2 text-2xl font-bold text-brand-navy">₹{loading ? '—' : data?.totalRewards || 0}</p>
          <p className="text-sm text-slate-500">Wallet Rewards Earned</p>
        </Card>
      </div>

      <Card className="space-y-4 p-6">
        <div className="flex items-center gap-2">
          <TicketCheck className="h-5 w-5 text-brand-orange" />
          <h3 className="font-semibold text-brand-navy">Have a referral code?</h3>
        </div>
        <p className="text-sm text-slate-600">Apply a friend’s code once. Your own referral code cannot be used on your account.</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            value={claimCode}
            onChange={(event) => setClaimCode(event.target.value.toUpperCase())}
            placeholder="Enter friend’s referral code"
            maxLength={40}
            autoCapitalize="characters"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-brand-orange"
          />
          <Button onClick={applyReferral} disabled={claiming || !claimCode.trim()}>
            {claiming ? 'Applying...' : 'Apply Code'}
          </Button>
        </div>
      </Card>

      <Card className="space-y-4 p-6">
        <div>
          <p className="text-sm text-slate-500">Your referral code</p>
          <div className="mt-1 flex items-center gap-2">
            <code className="flex-1 rounded-lg bg-slate-100 px-4 py-3 font-bold text-brand-navy">{code || 'Loading code…'}</code>
            <Button variant="outline" disabled={!code} onClick={() => void copy(code)}><Copy className="h-4 w-4" /></Button>
          </div>
        </div>
        <div>
          <p className="text-sm text-slate-500">Share link</p>
          <div className="mt-1 flex items-center gap-2">
            <input readOnly value={code ? link : ''} placeholder="Your referral link will appear here" className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none" />
            <Button disabled={!code} onClick={() => void copy(link)}>Copy Link</Button>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="mb-3 flex items-center gap-2 font-bold text-brand-navy"><Trophy className="h-4 w-4" /> Your Referrals</h3>
        {loading ? <SkeletonPulse /> : referredPeople.length === 0 ? (
          <EmptyState icon={Users} title="No Referrals Yet" description="Share your code with friends to start earning rewards." />
        ) : (
          <div className="space-y-2">
            {referredPeople.map((person) => (
              <div key={person.id} className="flex flex-col justify-between gap-2 rounded-lg border p-3 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-medium text-brand-navy">{person.name}</p>
                  <p className="text-xs text-slate-500">{new Date(person.createdAt).toLocaleDateString()} · {Array.from(new Set(person.milestones)).join(' + ')}</p>
                </div>
                <span className="text-sm font-bold text-green-600">₹{person.total} credited</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
