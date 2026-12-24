'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import api from '@/lib/api';
import { MapPin, RefreshCw, Users, Wrench, CalendarDays } from 'lucide-react';

type CityRow = { _id: string; city?: string; bookings?: number; completed?: number; cancelled?: number; pending?: number; customers?: number; providers?: number; verified?: number; online?: number };
type CityAnalytics = {
  totals: { bookings: number; customers: number; providers: number; verifiedProviders: number; onlineProviders: number };
  bookingCities: CityRow[];
  customerCities: CityRow[];
  providerCities: CityRow[];
};

const today = new Date();
const isoDate = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const start = new Date(today);
start.setDate(start.getDate() - 29);

function CityTable({ title, rows, kind }: { title: string; rows: CityRow[]; kind: 'bookings' | 'customers' | 'providers' }) {
  const empty = !rows?.length;
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-100 p-4"><h2 className="font-semibold text-brand-navy">{title}</h2></div>
      {empty ? <p className="p-5 text-sm text-slate-500">Is period ke liye city data available nahi hai.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr><th className="p-3">City</th><th className="p-3 text-right">{kind === 'bookings' ? 'Bookings' : kind === 'customers' ? 'Customers' : 'Providers'}</th>
                {kind === 'bookings' ? <><th className="p-3 text-right">Completed</th><th className="p-3 text-right">Pending</th><th className="p-3 text-right">Cancelled</th></> : null}
                {kind === 'providers' ? <><th className="p-3 text-right">Verified</th><th className="p-3 text-right">Online</th></> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => <tr key={row._id} className="border-t border-slate-100">
                <td className="p-3 font-medium">{row.city?.trim() || 'Unknown'}</td>
                <td className="p-3 text-right tabular-nums">{kind === 'bookings' ? row.bookings : kind === 'customers' ? row.customers : row.providers}</td>
                {kind === 'bookings' ? <><td className="p-3 text-right">{row.completed || 0}</td><td className="p-3 text-right">{row.pending || 0}</td><td className="p-3 text-right">{row.cancelled || 0}</td></> : null}
                {kind === 'providers' ? <><td className="p-3 text-right">{row.verified || 0}</td><td className="p-3 text-right">{row.online || 0}</td></> : null}
              </tr>)}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default function CityAnalyticsPage() {
  const [from, setFrom] = useState(isoDate(start));
  const [to, setTo] = useState(isoDate(today));
  const [applied, setApplied] = useState({ from: isoDate(start), to: isoDate(today) });
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-city-analytics', applied.from, applied.to],
    queryFn: async () => (await api.get('/admin/analytics/cities', { params: applied })).data.data as CityAnalytics,
    staleTime: 30000,
  });

  const apply = () => {
    if (!from || !to || from > to) return;
    setApplied({ from, to });
  };

  const totals = data?.totals;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-2xl font-bold text-brand-navy">City-wise Operations</h1><p className="mt-1 text-sm text-slate-500">Bookings, customer base aur provider coverage ka city-wise overview.</p></div>
        <button onClick={() => refetch()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><RefreshCw className="h-4 w-4" /> Refresh</button>
      </div>
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <label className="text-sm"><span className="mb-1 block text-slate-500">From date</span><input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" /></label>
        <label className="text-sm"><span className="mb-1 block text-slate-500">To date</span><input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" /></label>
        <button onClick={apply} disabled={!from || !to || from > to} className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Apply Filter</button>
        <p className="text-xs text-slate-500">Maximum date range: 366 days. Customer/provider counts are current totals; booking counts use selected dates.</p>
      </Card>
      {error ? <p className="text-sm text-red-600">City analytics load nahi ho paya. Date range check karke retry karein.</p> : null}
      {isLoading ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{Array.from({length:5}).map((_,i)=><Skeleton key={i} className="h-24" />)}</div> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Card className="p-4"><CalendarDays className="h-5 w-5 text-brand-orange" /><p className="mt-2 text-2xl font-bold">{totals?.bookings ?? 0}</p><p className="text-sm text-slate-500">Bookings in period</p></Card>
          <Card className="p-4"><Users className="h-5 w-5 text-brand-orange" /><p className="mt-2 text-2xl font-bold">{totals?.customers ?? 0}</p><p className="text-sm text-slate-500">Active customers</p></Card>
          <Card className="p-4"><Wrench className="h-5 w-5 text-brand-orange" /><p className="mt-2 text-2xl font-bold">{totals?.providers ?? 0}</p><p className="text-sm text-slate-500">Total providers</p></Card>
          <Card className="p-4"><MapPin className="h-5 w-5 text-brand-orange" /><p className="mt-2 text-2xl font-bold">{totals?.verifiedProviders ?? 0}</p><p className="text-sm text-slate-500">Verified providers</p></Card>
          <Card className="p-4"><MapPin className="h-5 w-5 text-green-600" /><p className="mt-2 text-2xl font-bold">{totals?.onlineProviders ?? 0}</p><p className="text-sm text-slate-500">Verified & online</p></Card>
        </div>
      )}
      <CityTable title="Bookings by city" rows={data?.bookingCities || []} kind="bookings" />
      <div className="grid gap-5 xl:grid-cols-2">
        <CityTable title="Customer coverage by city" rows={data?.customerCities || []} kind="customers" />
        <CityTable title="Provider coverage by city" rows={data?.providerCities || []} kind="providers" />
      </div>
    </div>
  );
}
