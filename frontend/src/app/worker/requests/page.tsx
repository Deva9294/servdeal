'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import toast from 'react-hot-toast';
import { BriefcaseBusiness, CheckCircle2, Clock3, Phone, XCircle } from 'lucide-react';

type HireRequest = {
  _id: string; title: string; description?: string; workType: string; budget?: number; status: string; createdAt: string;
  skill?: { name: string };
  customer?: { name?: string; phone?: string; city?: string; avatar?: string };
};

export default function WorkerRequestsPage() {
  const [requests, setRequests] = useState<HireRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const load = useCallback(async () => {
    try { const response = await api.get('/workers/hire-requests/inbox'); setRequests(response.data?.requests || []); }
    catch { toast.error('Could not load customer work requests.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const respond = async (id: string, action: 'accept' | 'decline') => {
    setBusyId(id);
    try { await api.patch('/workers/hire-requests/' + id + '/respond', { action }); toast.success(action === 'accept' ? 'Work request accepted.' : 'Request declined.'); await load(); }
    catch (error: unknown) { const err = error as { response?: { data?: { message?: string } } }; toast.error(err.response?.data?.message || 'Could not update request.'); }
    finally { setBusyId(''); }
  };
  return <div className="mx-auto max-w-4xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-brand-navy">Customer work requests</h1><p className="mt-1 text-sm text-slate-500">Customers can invite you directly for work that matches your skills.</p></div><Button onClick={() => void load()} variant="outline">Refresh</Button></div>
    {loading ? <Card className="p-8 text-center text-sm text-slate-500">Loading requests...</Card> : requests.length ? <div className="space-y-3">{requests.map((request) => <Card key={request._id} className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold text-brand-navy">{request.title}</h2><p className="mt-1 text-sm text-slate-500">{request.skill?.name || 'Your skill'} · {request.workType}</p></div><span className={'rounded-full px-3 py-1 text-xs font-semibold capitalize ' + (request.status === 'accepted' ? 'bg-green-50 text-green-700' : request.status === 'pending' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600')}>{request.status}</span></div>
      <div className="mt-4 flex items-center gap-3">{request.customer?.avatar ? <img src={request.customer.avatar} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-50 text-orange-700"><BriefcaseBusiness className="h-5 w-5" /></div>}<div><p className="font-semibold text-slate-800">{request.customer?.name || 'ServDeal customer'}</p><p className="text-xs text-slate-500">{request.customer?.city || 'Nearby customer'}</p></div></div>
      {request.description && <p className="mt-3 text-sm text-slate-600">{request.description}</p>}
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500"><span><Clock3 className="mr-1 inline h-3.5 w-3.5" />{new Date(request.createdAt).toLocaleString('en-IN')}</span>{request.budget ? <span>Proposed budget: ₹{request.budget}</span> : <span>Budget: discuss with customer</span>}</div>
      {request.status === 'accepted' && request.customer?.phone && <p className="mt-3 rounded-xl bg-green-50 p-3 text-sm text-green-800"><Phone className="mr-2 inline h-4 w-4" />Customer contact: <a className="font-bold underline" href={'tel:' + request.customer.phone}>{request.customer.phone}</a></p>}
      {request.status === 'pending' && <div className="mt-4 flex flex-wrap justify-end gap-2"><Button size="sm" variant="outline" disabled={busyId === request._id} onClick={() => void respond(request._id, 'decline')}><XCircle className="mr-1 h-4 w-4" />Decline</Button><Button size="sm" disabled={busyId === request._id} onClick={() => void respond(request._id, 'accept')} className="bg-green-600 hover:bg-green-700"><CheckCircle2 className="mr-1 h-4 w-4" />Accept work</Button></div>}
    </Card>)}</div> : <Card className="p-8 text-center"><BriefcaseBusiness className="mx-auto h-9 w-9 text-slate-300" /><h2 className="mt-3 font-semibold text-brand-navy">No customer requests yet</h2><p className="mt-1 text-sm text-slate-500">Keep your profile verified and availability on to receive direct work invitations.</p></Card>}
  </div>;
}
