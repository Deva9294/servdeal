'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import toast from 'react-hot-toast';
import { ArrowLeft, BriefcaseBusiness, Clock3, MapPin, Phone, XCircle } from 'lucide-react';

type HireRequest = {
  _id: string; title: string; description?: string; workType: string; budget?: number; status: string; createdAt: string;
  skill?: { name: string };
  worker?: { user?: { name?: string; phone?: string; city?: string; avatar?: string }; profilePicture?: string; experienceYears?: number; expectedDailyWage?: number; ratingAvg?: number };
};

export default function CustomerWorkerRequestsPage() {
  const [requests, setRequests] = useState<HireRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try { const response = await api.get('/workers/hire-requests/mine'); setRequests(response.data?.requests || []); }
    catch { toast.error('Could not load your worker requests.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const cancel = async (id: string) => {
    try { await api.patch('/workers/hire-requests/' + id + '/cancel'); toast.success('Request cancelled.'); await load(); }
    catch (error: unknown) { const err = error as { response?: { data?: { message?: string } } }; toast.error(err.response?.data?.message || 'Could not cancel request.'); }
  };
  const statusStyle: Record<string, string> = { pending: 'bg-amber-50 text-amber-700', accepted: 'bg-green-50 text-green-700', declined: 'bg-rose-50 text-rose-700', cancelled: 'bg-slate-100 text-slate-600', completed: 'bg-blue-50 text-blue-700' };
  return <div className="mx-auto max-w-4xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><Link href="/workers/find" className="mb-2 inline-flex items-center gap-1 text-sm text-orange-700"><ArrowLeft className="h-4 w-4" /> Find workers</Link><h1 className="text-2xl font-bold text-brand-navy">My worker requests</h1><p className="mt-1 text-sm text-slate-500">Track invitations sent to workers near you.</p></div><Button onClick={() => void load()} variant="outline">Refresh</Button></div>
    {loading ? <Card className="p-8 text-center text-sm text-slate-500">Loading requests...</Card> : requests.length ? <div className="space-y-3">{requests.map((request) => <Card key={request._id} className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold text-brand-navy">{request.title}</h2><p className="mt-1 text-sm text-slate-500">{request.skill?.name || 'Worker service'} · {request.workType}</p></div><span className={'rounded-full px-3 py-1 text-xs font-semibold capitalize ' + (statusStyle[request.status] || statusStyle.pending)}>{request.status}</span></div>
      <div className="mt-4 flex items-center gap-3">{request.worker?.profilePicture || request.worker?.user?.avatar ? <img src={request.worker.profilePicture || request.worker.user?.avatar} alt="" className="h-11 w-11 rounded-full object-cover" /> : <div className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-50 text-orange-700"><BriefcaseBusiness className="h-5 w-5" /></div>}<div><p className="font-semibold text-slate-800">{request.worker?.user?.name || 'Worker'}</p><p className="text-xs text-slate-500">{request.worker?.user?.city || ''} · {request.worker?.experienceYears || 0} years experience</p></div></div>
      {request.description && <p className="mt-3 text-sm text-slate-600">{request.description}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500"><span><Clock3 className="mr-1 inline h-3.5 w-3.5" />{new Date(request.createdAt).toLocaleString('en-IN')}</span>{request.budget ? <span>Budget: ₹{request.budget}</span> : null}</div>
      {request.status === 'accepted' && request.worker?.user?.phone && <p className="mt-3 rounded-xl bg-green-50 p-3 text-sm text-green-800"><Phone className="mr-2 inline h-4 w-4" />Worker contact: <a className="font-bold underline" href={'tel:' + request.worker.user.phone}>{request.worker.user.phone}</a></p>}
      {request.status === 'pending' && <div className="mt-4 flex justify-end"><Button variant="outline" size="sm" onClick={() => void cancel(request._id)}><XCircle className="mr-1 h-4 w-4" />Cancel request</Button></div>}
    </Card>)}</div> : <Card className="p-8 text-center"><MapPin className="mx-auto h-9 w-9 text-slate-300" /><h2 className="mt-3 font-semibold text-brand-navy">No worker requests yet</h2><p className="mt-1 text-sm text-slate-500">Find a verified worker and send your first work request.</p><Link href="/workers/find"><Button className="mt-4">Find workers</Button></Link></Card>}
  </div>;
}
