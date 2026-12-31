'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/lib/utils';

type Payout = { _id:string; payoutId:string; amount:number; status:string; payoutMethod:string; destination?:{accountName?:string;accountLast4?:string;upiId?:string}; user?:{name?:string;phone?:string;email?:string}; worker?:{experienceYears?:number}; createdAt:string; payoutReference?:string; rejectionReason?:string };
export default function AdminWorkerPayoutsPage() {
  const [status,setStatus]=useState('pending'); const [refs,setRefs]=useState<Record<string,string>>({}); const [reasons,setReasons]=useState<Record<string,string>>({}); const [busy,setBusy]=useState(''); const [notice,setNotice]=useState('');
  const qc=useQueryClient();
  const {data:items=[],isLoading,error}=useQuery({queryKey:['admin-worker-payouts',status],queryFn:async()=>{const r=await api.get('/admin/worker-payouts',{params:{status}});return (r.data.data||[]) as Payout[];}});
  const act=async(p:Payout,action:'release'|'reject')=>{const value=action==='release'?refs[p._id]?.trim():reasons[p._id]?.trim();if(!value||value.length<(action==='release'?4:5)){setNotice(action==='release'?'Actual UTR/reference (कम से कम 4 अक्षर) डालें।':'Rejection reason (कम से कम 5 अक्षर) डालें।');return;}setBusy(p._id);setNotice('');try{await api.patch('/admin/worker-payouts/'+p._id+'/'+action,action==='release'?{payoutReference:value}:{reason:value});setNotice(action==='release'?'Payout released mark हो गया।':'Payout reject हुआ और wallet balance वापस किया गया।');await qc.invalidateQueries({queryKey:['admin-worker-payouts']});}catch(e: unknown){setNotice(e instanceof Error ? e.message : 'Action पूरा नहीं हुआ।');}finally{setBusy('');}};
  return <div className="space-y-5"><div><h2 className="text-2xl font-bold text-brand-navy">Worker Payouts</h2><p className="text-sm text-slate-500">Transfer करने के बाद वास्तविक UTR डालकर ही release mark करें।</p></div>
    <div className="flex flex-wrap gap-2">{['pending','released','rejected','all'].map(s=><button key={s} onClick={()=>setStatus(s)} className={'rounded-xl border px-4 py-2 text-sm '+(status===s?'bg-brand-navy text-white':'bg-white')}>{s}</button>)}</div>
    {notice&&<p role="status" className="rounded-xl bg-slate-100 p-3 text-sm">{notice}</p>}{isLoading&&<p>Loading payouts…</p>}{error&&<p className="text-red-600">Payout list load नहीं हुई।</p>}{!isLoading&&!items.length&&<Card className="p-6 text-sm text-slate-500">कोई payout request नहीं है।</Card>}
    <div className="grid gap-4">{items.map(p=><Card key={p._id} className="space-y-3 p-4"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-bold">{p.user?.name||'Worker'} · {p.payoutId}</h3><p className="text-sm text-slate-500">{p.user?.phone||''} · {p.payoutMethod} · {new Date(p.createdAt).toLocaleString('en-IN')}</p></div><div className="text-right"><p className="text-lg font-bold">{formatCurrency(p.amount)}</p><p className="text-xs uppercase text-slate-500">{p.status}</p></div></div>
      <p className="text-sm">Destination: {p.payoutMethod==='upi'?(p.destination?.upiId||'UPI'):(p.destination?.accountName||'Bank')+' ····'+(p.destination?.accountLast4||'')}</p>
      {p.status==='pending'&&<><input className="w-full rounded-lg border p-2 text-sm" placeholder="Actual bank/UPI UTR / transfer reference" value={refs[p._id]||''} onChange={e=>setRefs(v=>({...v,[p._id]:e.target.value}))}/><input className="w-full rounded-lg border p-2 text-sm" placeholder="Rejection reason (if rejecting)" value={reasons[p._id]||''} onChange={e=>setReasons(v=>({...v,[p._id]:e.target.value}))}/><div className="flex flex-wrap gap-2"><Button disabled={!!busy} onClick={()=>act(p,'release')}>{busy===p._id?'Saving…':'Confirm transfer & release'}</Button><Button disabled={!!busy} variant="outline" onClick={()=>act(p,'reject')}>Reject & refund wallet</Button></div></>}
      {p.payoutReference&&<p className="text-sm">UTR: {p.payoutReference}</p>}{p.rejectionReason&&<p className="text-sm text-red-600">Reason: {p.rejectionReason}</p>}
    </Card>)}</div>
  </div>;
}
