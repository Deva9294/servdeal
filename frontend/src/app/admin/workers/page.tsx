'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

type Worker = {
  _id: string; verificationStatus: string; locationVerificationStatus?: string; location?: { coordinates?: number[] }; pendingLocation?: { coordinates?: number[] }; experienceYears?: number;
  skills?: { name?: string }[]; kycDocuments?: { type: string; url: string; lastFour?: string; status: string }[];
  bankDetails?: { accountName?: string; ifsc?: string; upiId?: string; verificationStatus?: string };
  user?: { name?: string; email?: string; phone?: string; city?: string; state?: string };
};

export default function AdminWorkersPage() {
  const [status, setStatus] = useState('pending');
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('all');
  const [reasons, setReasons] = useState<Record<string,string>>({});
  const [bankStatus, setBankStatus] = useState<Record<string,string>>({});
  const [busy, setBusy] = useState('');
  const [locationBusy, setLocationBusy] = useState('');
  const [notice, setNotice] = useState('');
  const qc = useQueryClient();
  const { data: workers = [], isLoading, error } = useQuery({
    queryKey: ['admin-workers', status],
    queryFn: async () => { const r = await api.get('/admin/workers', { params: { status } }); return (r.data.data || []) as Worker[]; },
  });
  const cityOptions = [...new Set(workers.map((w) => w.user?.city?.trim()).filter(Boolean) as string[])].sort((a,b) => a.localeCompare(b));
  const visibleWorkers = workers.filter((w) => {
    const city = w.user?.city?.trim() || '';
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || [w.user?.name, w.user?.email, w.user?.phone, city, ...(w.skills || []).map((s) => s.name)].some((v) => String(v || '').toLowerCase().includes(term));
    const matchesCity = cityFilter === 'all' || (cityFilter === '__unknown__' ? !city : city.toLowerCase() === cityFilter.toLowerCase());
    return matchesSearch && matchesCity;
  });
  const reviewLocation = async (worker: Worker, next: 'verified'|'rejected') => {
    setLocationBusy(worker._id); setNotice('');
    try {
      await api.patch('/admin/workers/' + worker._id + '/location/review', { status: next });
      setNotice(next === 'verified' ? 'Worker GPS location approved. Worker can now go online after KYC approval.' : 'Worker GPS location rejected. Worker must submit GPS again.');
      await qc.invalidateQueries({ queryKey: ['admin-workers'] });
    } catch (e: unknown) { setNotice(e instanceof Error ? e.message : 'GPS review नहीं हो पाया।'); }
    finally { setLocationBusy(''); }
  };
  const review = async (worker: Worker, next: 'verified'|'rejected') => {
    const reason = reasons[worker._id] || '';
    if (next === 'rejected' && reason.trim().length < 5) { setNotice('Rejection reason कम से कम 5 अक्षर का होना चाहिए।'); return; }
    setBusy(worker._id); setNotice('');
    try {
      await api.patch('/admin/workers/' + worker._id + '/verify', { status: next, reason, ...(bankStatus[worker._id] ? { bankStatus: bankStatus[worker._id] } : {}) });
      setNotice('Worker verification update हो गया।');
      await qc.invalidateQueries({ queryKey: ['admin-workers'] });
    } catch (e: unknown) { setNotice(e instanceof Error ? e.message : 'Update नहीं हो पाया।'); }
    finally { setBusy(''); }
  };
  return (
    <div className="space-y-5">
      <div><h2 className="text-2xl font-bold text-brand-navy">Worker KYC Review</h2><p className="text-sm text-slate-500">Worker documents और bank verification को सुरक्षित तरीके से review करें।</p></div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">{['pending','verified','rejected','all'].map(s => <button key={s} onClick={() => setStatus(s)} className={'rounded-xl border px-4 py-2 text-sm ' + (status===s?'bg-brand-navy text-white':'bg-white')}>{s}</button>)}</div>
        <div className="flex flex-wrap gap-2">
          <input aria-label="Search workers" placeholder="Search name, phone, email, skill..." value={search} onChange={e=>setSearch(e.target.value)} className="min-w-52 rounded-lg border px-3 py-2 text-sm" />
          <select aria-label="Filter workers by city" value={cityFilter} onChange={e=>setCityFilter(e.target.value)} className="rounded-lg border bg-white px-3 py-2 text-sm">
            <option value="all">All cities</option>
            {cityOptions.map(city=><option key={city} value={city}>{city}</option>)}
            <option value="__unknown__">City not set</option>
          </select>
        </div>
      </div>
      <p className="text-xs text-slate-500">{visibleWorkers.length} workers shown · {workers.length} loaded</p>
      {notice && <p role="status" className="rounded-xl bg-slate-100 p-3 text-sm">{notice}</p>}
      {isLoading && <p>Loading workers…</p>}{error && <p className="text-red-600">Workers load नहीं हुए। Refresh करें।</p>}
      {!isLoading && visibleWorkers.length===0 && <Card className="p-6 text-sm text-slate-500">इस filter में कोई worker नहीं मिला।</Card>}
      <div className="grid gap-4">{visibleWorkers.map(w => <Card key={w._id} className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold">{w.user?.name || 'Worker'}</h3><p className="text-sm text-slate-500">{w.user?.phone || '—'} · {w.user?.email || '—'}</p><p className="text-sm text-slate-500">{w.user?.city || ''} {w.user?.state || ''} · Experience: {w.experienceYears || 0} years</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{w.verificationStatus}</span></div>
        <p className="text-sm"><b>Skills:</b> {(w.skills||[]).map(s=>s.name).filter(Boolean).join(', ') || '—'}</p>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
          <p><b>GPS location status:</b> <span className="capitalize">{w.locationVerificationStatus || 'pending'}</span></p>
          <p className="mt-1 text-xs text-slate-500">Submitted coordinates: {(w.pendingLocation?.coordinates || w.location?.coordinates || []).join(', ') || 'Not submitted'}</p>
          {w.locationVerificationStatus !== 'verified' && (w.pendingLocation?.coordinates?.length || w.location?.coordinates?.length) ? <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" disabled={!!locationBusy} onClick={() => reviewLocation(w, 'verified')}>{locationBusy === w._id ? 'Saving…' : 'Approve GPS location'}</Button><Button size="sm" variant="outline" disabled={!!locationBusy} onClick={() => reviewLocation(w, 'rejected')}>Reject GPS</Button></div> : null}
        </div>
        <div><p className="mb-2 text-sm font-semibold">KYC documents</p><div className="flex flex-wrap gap-2">{(w.kycDocuments||[]).map((d,i)=><a key={i} href={d.url} target="_blank" rel="noreferrer" className="rounded-lg border px-3 py-2 text-sm underline">{d.type} {d.lastFour ? '••'+d.lastFour : ''} · {d.status}</a>)}</div>{!(w.kycDocuments||[]).length && <p className="text-sm text-amber-700">Documents uploaded नहीं हैं।</p>}</div>
        <div className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-2"><p>Bank holder: {w.bankDetails?.accountName || '—'}</p><p>IFSC: {w.bankDetails?.ifsc || '—'}</p><p>UPI: {w.bankDetails?.upiId || '—'}</p><p>Bank status: {w.bankDetails?.verificationStatus || 'not-submitted'}</p></div>
        <div className="flex flex-wrap gap-2"><select aria-label="Bank verification" className="rounded-lg border p-2 text-sm" value={bankStatus[w._id] || ''} onChange={e=>setBankStatus(v=>({...v,[w._id]:e.target.value}))}><option value="">Bank status unchanged</option><option value="verified">Bank verified</option><option value="rejected">Bank rejected</option><option value="pending">Bank pending</option></select><input className="min-w-0 flex-1 rounded-lg border p-2 text-sm" placeholder="Rejection reason (if rejecting)" value={reasons[w._id]||''} onChange={e=>setReasons(v=>({...v,[w._id]:e.target.value}))}/></div>
        <div className="flex flex-wrap gap-2"><Button disabled={!!busy} onClick={()=>review(w,'verified')}>{busy===w._id?'Saving…':'Approve worker'}</Button><Button disabled={!!busy} variant="outline" onClick={()=>review(w,'rejected')}>Reject worker</Button></div>
      </Card>)}</div>
    </div>
  );
}
