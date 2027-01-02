'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, MapPin, Star, BriefcaseBusiness, Phone, Mail, Clock3, BadgeCheck, Store, Wrench } from 'lucide-react';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatCurrency } from '@/lib/utils';

type ProviderProfile = {
  _id: string; name: string; email: string; phone: string; avatar: string;
  shopName: string; shopPhoto: string; shopAddress: { line1?: string; city?: string; state?: string; pincode?: string };
  experienceYears: number; rating: number; reviewCount: number; completedJobs: number;
  totalJobRequests: number; acceptedJobs: number; bio: string; skills: string[];
  categories: string[]; services: { _id: string; name: string; slug: string; image?: string; basePrice?: number }[];
  servicePricing: { service: string; serviceFee: number; labourCharge: number }[];
  travelRatePerKm: number; labourCharge: number; verified: boolean; memberSince?: string;
};

export default function CustomerProviderProfilePage() {
  const params = useParams<{ id: string }>();
  const { data: profile, isLoading, isError } = useQuery<ProviderProfile>({
    queryKey: ['public-provider-profile', params.id],
    queryFn: async () => {
      const response = await api.get(`/providers/${params.id}/public`);
      return response.data.data;
    },
    enabled: Boolean(params.id),
    staleTime: 60_000,
  });

  if (isLoading) return <div className="mx-auto max-w-4xl space-y-4 p-4"><Skeleton className="h-56"/><Skeleton className="h-40"/><Skeleton className="h-40"/></div>;
  if (isError || !profile) return <div className="mx-auto max-w-3xl p-6"><Card className="p-8 text-center"><h1 className="text-lg font-bold text-brand-navy">Provider profile unavailable</h1><p className="mt-2 text-sm text-slate-500">This provider may no longer be verified. Please return to nearby providers.</p><Link href="/dashboard"><Button className="mt-5">Back to Dashboard</Button></Link></Card></div>;

  const address = [profile.shopAddress?.line1, profile.shopAddress?.city, profile.shopAddress?.state, profile.shopAddress?.pincode].filter(Boolean).join(', ');
  const priceFor = (serviceId: string) => profile.servicePricing?.find((item) => item.service === serviceId);

  return <main className="mx-auto max-w-4xl space-y-5 p-3 sm:p-5 lg:p-7">
    <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-brand-orange"><ArrowLeft className="h-4 w-4"/> Back to nearby providers</Link>
    <Card className="overflow-hidden">
      <div className="h-32 bg-gradient-to-r from-brand-navy to-slate-700 sm:h-44">
        {profile.shopPhoto ? <img src={profile.shopPhoto} alt={profile.shopName || 'Provider shop'} className="h-full w-full object-cover"/> : null}
      </div>
      <div className="px-4 pb-5 sm:px-6">
        <div className="-mt-12 flex flex-wrap items-end justify-between gap-3 sm:-mt-14">
          <div className="h-24 w-24 overflow-hidden rounded-2xl border-4 border-white bg-orange-50 shadow sm:h-28 sm:w-28">
            {profile.avatar ? <img src={profile.avatar} alt={profile.name} className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center text-3xl font-bold text-brand-orange">{profile.name.charAt(0)}</div>}
          </div>
          {profile.verified && <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-green-50 px-3 py-1.5 text-xs font-bold text-green-700"><BadgeCheck className="h-4 w-4"/> Verified Provider</span>}
        </div>
        <h1 className="mt-3 text-2xl font-extrabold text-brand-navy">{profile.name}</h1>
        <p className="mt-1 text-sm text-slate-600">{profile.shopName || 'Independent Service Professional'}</p>
        {address && <p className="mt-2 flex items-start gap-2 text-sm text-slate-500"><MapPin className="mt-0.5 h-4 w-4 shrink-0"/>{address}</p>}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat icon={<Star className="h-4 w-4 text-amber-500"/>} value={profile.rating.toFixed(1)} label={`${profile.reviewCount} ratings`}/>
          <Stat icon={<BriefcaseBusiness className="h-4 w-4 text-brand-orange"/>} value={String(profile.completedJobs)} label="Jobs completed"/>
          <Stat icon={<Clock3 className="h-4 w-4 text-brand-orange"/>} value={`${profile.experienceYears} yrs`} label="Experience"/>
          <Stat icon={<BadgeCheck className="h-4 w-4 text-green-600"/>} value="Verified" label="Profile status"/>
        </div>
      </div>
    </Card>

    <div className="grid gap-5 md:grid-cols-2">
      <Card className="p-5">
        <h2 className="mb-3 flex items-center gap-2 font-bold text-brand-navy"><Store className="h-5 w-5 text-brand-orange"/> About provider</h2>
        <p className="whitespace-pre-line text-sm leading-6 text-slate-600">{profile.bio || 'Provider has not added a description yet.'}</p>
        {profile.skills?.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{profile.skills.map((skill) => <span key={skill} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">{skill}</span>)}</div>}
      </Card>
      <Card className="p-5">
        <h2 className="mb-3 font-bold text-brand-navy">Contact details</h2>
        {profile.phone ? <a href={`tel:${profile.phone}`} className="mb-3 flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm hover:bg-orange-50"><Phone className="h-4 w-4 text-brand-orange"/><span>{profile.phone}</span></a> : <p className="mb-3 text-sm text-slate-500">Phone number not provided</p>}
        {profile.email ? <a href={`mailto:${profile.email}`} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm hover:bg-orange-50"><Mail className="h-4 w-4 text-brand-orange"/><span className="break-all">{profile.email}</span></a> : <p className="text-sm text-slate-500">Email not provided</p>}
      </Card>
    </div>

    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 font-bold text-brand-navy"><Wrench className="h-5 w-5 text-brand-orange"/> Services and pricing</h2>
      <div className="space-y-3">
        {(profile.services || []).map((service) => {
          const pricing = priceFor(service._id);
          return <div key={service._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3">
            <div className="flex min-w-0 items-center gap-3">{service.image && <img src={service.image} alt={service.name} className="h-12 w-12 shrink-0 rounded-lg object-cover" />}<div><p className="font-semibold text-slate-800">{service.name}</p><p className="mt-1 text-xs text-slate-500">Provider service fee {pricing ? formatCurrency(pricing.serviceFee) : 'Contact for price'} · Labour {pricing ? formatCurrency(pricing.labourCharge) : formatCurrency(profile.labourCharge)}</p></div></div>
            <Link href={`/dashboard/book?provider=${profile._id}&service=${service.slug}`}><Button size="sm" className="bg-brand-orange hover:bg-brand-orange/90">Book</Button></Link>
          </div>;
        })}
      </div>
      <p className="mt-4 text-xs text-slate-500">Travel charge: {formatCurrency(profile.travelRatePerKm)} per km. Final amount is confirmed during booking.</p>
    </Card>
  </main>;
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return <div className="rounded-xl bg-slate-50 p-3"><div className="flex items-center gap-2 text-lg font-extrabold text-brand-navy">{icon}{value}</div><p className="mt-1 text-[11px] text-slate-500">{label}</p></div>;
}
