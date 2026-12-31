'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { ShieldCheck, ShieldAlert } from 'lucide-react';

type Credential = { id: string; name: string; avatar?: string; role: string; verified: boolean; status: string; issuedAt?: string };
export default function EmployeeCredentialVerificationPage() {
  const params = useParams<{ id: string }>();
  const [credential, setCredential] = useState<Credential | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!params.id) return;
    api.get(`/users/employee-id/${encodeURIComponent(params.id)}`)
      .then(({ data }) => setCredential(data.credential || null))
      .catch(() => setCredential(null))
      .finally(() => setLoading(false));
  }, [params.id]);
  return <main className="mx-auto flex min-h-[70vh] max-w-xl items-center px-4 py-10"><Card className="w-full p-7 text-center">
    <p className="text-xs font-bold tracking-[0.2em] text-brand-orange">SERVDEAL · ID VERIFICATION</p>
    {loading ? <p className="mt-6 text-slate-500">Checking credential…</p> : credential ? <><div className="mx-auto mt-5 h-24 w-24 overflow-hidden rounded-2xl bg-slate-100">{credential.avatar ? <img src={credential.avatar} alt={credential.name} className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center text-3xl font-bold text-brand-navy">{credential.name?.[0]}</div>}</div><h1 className="mt-4 text-2xl font-extrabold text-brand-navy">{credential.name}</h1><p className="mt-1 text-sm text-slate-500">{credential.role}</p><p className="mt-3 font-mono text-sm">{credential.id}</p><div className={`mx-auto mt-5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${credential.verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{credential.verified ? <ShieldCheck className="h-4 w-4"/> : <ShieldAlert className="h-4 w-4"/>}{credential.verified ? 'Account verified' : 'Verification pending'}</div><p className="mt-5 text-xs text-slate-500">This check confirms the current ServDeal employee account status. It is not a government identity verification.</p></> : <><ShieldAlert className="mx-auto mt-5 h-12 w-12 text-red-500"/><h1 className="mt-4 text-xl font-bold text-brand-navy">Credential not found or inactive</h1><p className="mt-2 text-sm text-slate-500">This employee ID could not be verified.</p></>}
  </Card></main>;
}
