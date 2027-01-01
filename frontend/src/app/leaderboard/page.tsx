'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Trophy, Star, MapPin, Award, Medal } from 'lucide-react';
import { API_URL } from '@/lib/constants';
import { useState } from 'react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { Card } from '@/components/ui/Card';

type Leader = { providerId: string; rank: number; name?: string; city?: string; rating?: number; completedJobs?: number };

export default function LeaderboardPage() {
  const [city, setCity] = useState('');
  const { data: providers = [], isLoading, isError } = useQuery<Leader[]>({
    queryKey: ['leaderboard', city],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (city.trim()) params.set('city', city.trim());
      params.set('limit', '50');
      const response = await fetch(`${API_URL}/leaderboard/city?${params.toString()}`);
      if (!response.ok) throw new Error('Unable to load leaderboard');
      const payload = await response.json();
      return payload.data || [];
    },
  });

  const rankIcon = (rank: number) => {
    if (rank === 1) return <Trophy className="h-6 w-6 text-amber-500" />;
    if (rank === 2) return <Medal className="h-6 w-6 text-slate-400" />;
    if (rank === 3) return <Award className="h-6 w-6 text-amber-700" />;
    return <span className="flex h-6 w-6 items-center justify-center text-sm font-bold text-slate-400">{rank}</span>;
  };

  return (
    <PublicLayout>
      <section className="bg-gradient-to-br from-[#0b1f4d] to-blue-950 py-14 text-white"><div className="mx-auto max-w-5xl px-4 text-center"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white/10"><Trophy className="h-7 w-7 text-orange-300" /></div><h1 className="mt-5 text-3xl font-bold md:text-4xl">Professional leaderboard</h1><p className="mt-3 text-sm text-white/70">Recognising professionals through customer ratings and completed service activity.</p></div></section>
      <section className="pb-20"><div className="mx-auto max-w-4xl px-4">
        <Card className="mt-8 rounded-2xl border border-slate-100 p-5 shadow-sm"><label htmlFor="leaderboard-city" className="mb-2 block text-sm font-semibold text-brand-navy">Filter by city</label><input id="leaderboard-city" type="text" placeholder="Enter city name" value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-brand-orange focus:ring-2 focus:ring-orange-100" /></Card>
        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          {isLoading ? <div role="status" className="p-10 text-center text-sm text-slate-500">Loading leaderboard…</div>
            : isError ? <div role="alert" className="p-10 text-center text-sm text-rose-600">Leaderboard is temporarily unavailable. Please try again later.</div>
            : !providers.length ? <div className="flex flex-col items-center p-12 text-center"><Trophy className="h-12 w-12 text-slate-300" /><p className="mt-4 font-semibold text-brand-navy">No public rankings available</p><p className="mt-2 text-sm text-slate-500">Try another city or check again later.</p></div>
            : <div className="divide-y divide-slate-100">{providers.map((provider, index) => <motion.div key={provider.providerId} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.02 }} className="flex items-center gap-4 p-4 transition hover:bg-slate-50">
              <div className="w-8 text-center">{rankIcon(provider.rank || index + 1)}</div>
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-100 text-sm font-bold text-orange-700">{provider.name?.charAt(0) || 'P'}</div>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold text-brand-navy">{provider.name || 'Service professional'}</p><div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500"><span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{provider.city || 'Location not listed'}</span><span className="flex items-center gap-1"><Star className="h-3 w-3 fill-amber-400 text-amber-400" />{Number(provider.rating || 0).toFixed(1)}</span></div></div>
              <div className="text-right"><p className="text-sm font-semibold text-brand-navy">{provider.completedJobs || 0}</p><p className="text-xs text-slate-500">completed jobs</p></div>
            </motion.div>)}</div>}
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">Rankings are based on platform activity and may change. Individual earnings and private account information are not displayed.</p>
      </div></section>
    </PublicLayout>
  );
}