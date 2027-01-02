'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BadgeCheck, BriefcaseBusiness, Clock3, MapPin, ShieldCheck, Star, UserRound, Wrench } from 'lucide-react';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import WorkerAreaMap from '@/components/workers/WorkerAreaMap';

type PublicWorker = {
  _id: string; name: string; avatar: string; city: string; state: string;
  skills: { _id: string; name: string; category?: string; image?: string }[];
  experienceYears: number; experienceSummary: string; bio: string;
  expectedDailyWage: number; expectedMonthlySalary: number; availabilityType: string;
  workingRadiusKm: number; locationApproximate?: { lat: number; lng: number; precision: 'approximate' } | null; ratingAvg: number; ratingCount: number;
  completedWorkCount: number; trustScore: number; verified: boolean; available: boolean;
};

export default function CustomerWorkerProfilePage() {
  const params = useParams<{ id: string }>();
  const { data: worker, isLoading, isError } = useQuery<PublicWorker>({
    queryKey: ['public-worker-profile', params.id],
    queryFn: async () => {
      const response = await api.get(`/workers/${params.id}/public`);
      return response.data.worker;
    },
    enabled: Boolean(params.id),
    staleTime: 30_000,
  });

  if (isLoading) return <div className="mx-auto max-w-4xl space-y-4 p-4"><Skeleton className="h-56"/><Skeleton className="h-40"/></div>;
  if (isError || !worker) return <main className="mx-auto max-w-3xl p-5"><Card className="p-8 text-center"><h1 className="text-lg font-bold text-brand-navy">Worker profile unavailable</h1><p className="mt-2 text-sm text-slate-500">This worker may be offline or no longer verified.</p><Link href="/workers/find"><Button className="mt-5">Find available workers</Button></Link></Card></main>;

  return <main className="mx-auto max-w-4xl space-y-5 p-3 sm:p-6">
    <Link href="/workers/find" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft className="h-4 w-4"/> Back to workers</Link>
    <Card className="overflow-hidden">
      <div className="h-28 bg-gradient-to-r from-[#0b1f4d] to-slate-700 sm:h-40"/>
      <div className="px-5 pb-6">
        <div className="-mt-12 flex items-end justify-between gap-3">
          <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-orange-50 text-orange-700 shadow">
            {worker.avatar ? <img src={worker.avatar} alt={worker.name} className="h-full w-full object-cover"/> : <UserRound className="h-10 w-10"/>}
          </div>
          <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-green-50 px-3 py-1.5 text-xs font-bold text-green-700"><BadgeCheck className="h-4 w-4"/> Verified · Online</span>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold text-brand-navy">{worker.name}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500"><MapPin className="h-4 w-4"/>{[worker.city, worker.state].filter(Boolean).join(', ') || 'Nearby worker'} · GPS-verified area</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat icon={<Star className="h-4 w-4 text-amber-500"/>} value={worker.ratingAvg.toFixed(1)} label={worker.ratingCount + ' ratings'}/>
          <Stat icon={<BriefcaseBusiness className="h-4 w-4 text-orange-600"/>} value={String(worker.completedWorkCount)} label="Completed jobs"/>
          <Stat icon={<Clock3 className="h-4 w-4 text-orange-600"/>} value={worker.experienceYears + ' yrs'} label="Experience"/>
          <Stat icon={<ShieldCheck className="h-4 w-4 text-green-600"/>} value={String(worker.trustScore)} label="Trust score"/>
        </div>
      </div>
    </Card>
    {worker.locationApproximate && <Card className="space-y-3 p-5"><div><h2 className="font-bold text-brand-navy">Approximate verified service area</h2><p className="mt-1 text-sm text-slate-500">Worker GPS area has been reviewed by ServDeal Admin.</p></div><WorkerAreaMap location={worker.locationApproximate}/></Card>}
    <div className="grid gap-5 md:grid-cols-2">
      <Card className="p-5"><h2 className="mb-3 flex items-center gap-2 font-bold text-brand-navy"><UserRound className="h-5 w-5 text-orange-600"/> About worker</h2><p className="whitespace-pre-line text-sm leading-6 text-slate-600">{worker.bio || worker.experienceSummary || 'No description added yet.'}</p><p className="mt-4 text-xs text-slate-500">Availability: {worker.availabilityType} · Travel range: up to {worker.workingRadiusKm} km</p></Card>
      <Card className="p-5"><h2 className="mb-3 flex items-center gap-2 font-bold text-brand-navy"><Wrench className="h-5 w-5 text-orange-600"/> Skills</h2><div className="flex flex-wrap gap-2">{worker.skills.map(skill=><span key={skill._id} className="inline-flex items-center gap-1.5 overflow-hidden rounded-full bg-orange-50 pr-3 text-xs font-medium text-orange-800">{skill.image && <img src={skill.image} alt="" className="h-8 w-8 object-cover" />}{skill.name}</span>)}</div><p className="mt-4 text-sm text-slate-600">Expected daily wage: {worker.expectedDailyWage > 0 ? '₹'+worker.expectedDailyWage : 'Discuss with worker'}</p>{worker.expectedMonthlySalary > 0 && <p className="mt-1 text-sm text-slate-600">Expected monthly salary: ₹{worker.expectedMonthlySalary}</p>}</Card>
    </div>
    <Card className="flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="font-semibold text-brand-navy">Request this worker</p><p className="mt-1 text-xs text-slate-500">Phone, email and exact location stay private until a request is accepted.</p></div><Link href={`/workers/find${worker.skills[0]?`?skillId=${worker.skills[0]._id}`:""}`}><Button className="bg-orange-600 hover:bg-orange-700">Find & request worker</Button></Link></Card>
  </main>;
}

function Stat({icon,value,label}:{icon:React.ReactNode;value:string;label:string}) {
  return <div className="rounded-xl bg-slate-50 p-3"><div className="flex items-center gap-2 text-lg font-extrabold text-brand-navy">{icon}{value}</div><p className="mt-1 text-[11px] text-slate-500">{label}</p></div>;
}
