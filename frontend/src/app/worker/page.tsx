'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Briefcase, CheckCircle2, UserRound, Wallet, MapPin, ShieldCheck, Clock3, Navigation, Star, FileBadge, ArrowUpRight } from 'lucide-react';

type Skill = { _id: string; name: string; category: string };
type WorkerProfile = {
  _id: string; skills: Skill[]; experienceYears: number; expectedDailyWage: number;
  expectedMonthlySalary?: number; verificationStatus: string; availableForWork: boolean;
  workingRadiusKm: number; ratingAvg?: number; ratingCount?: number; completedWorkCount?: number;
  location?: { coordinates?: [number, number] }; pendingLocation?: { coordinates?: [number, number] }; locationVerificationStatus?: string; locationVerifiedAt?: string | null; address?: { city?: string; state?: string };
  kycDocuments?: { type: string; status: string }[]; bankDetails?: { verificationStatus?: string };
};
type DashboardData = { worker: WorkerProfile; wallet?: { balance: number; transactions: { transactionId: string; amount: number; type: string; status: string; description?: string; createdAt: string }[] } };

export default function WorkerPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [experienceYears, setExperienceYears] = useState('1');
  const [expectedDailyWage, setExpectedDailyWage] = useState('800');
  const [workingRadiusKm, setWorkingRadiusKm] = useState('10');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locationUpdating, setLocationUpdating] = useState(false);

  const loadData = useCallback(async () => {
    const skillsRes = await api.get('/skills');
    setSkills(skillsRes.data.skills || []);
    let profileRes;
    try { profileRes = await api.get('/workers/me'); } catch { setData(null); return; }
    const payload = profileRes.data as DashboardData;
    setData(payload);
    setSelectedSkills((payload.worker.skills || []).map((skill) => skill._id));
    setExperienceYears(String(payload.worker.experienceYears ?? 0));
    setExpectedDailyWage(String(payload.worker.expectedDailyWage ?? 0));
    setWorkingRadiusKm(String(payload.worker.workingRadiusKm ?? 10));
  }, []);

  useEffect(() => { loadData().catch(() => toast.error('Could not load worker dashboard.')).finally(() => setLoading(false)); }, [loadData]);

  useEffect(() => {
    if (!data?.worker.availableForWork || data.worker.locationVerificationStatus !== 'verified') return;
    const sendHeartbeat = () => {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(
        (position) => {
          void api.post('/workers/location/heartbeat', {
            location: { type: 'Point', coordinates: [position.coords.longitude, position.coords.latitude] },
          }).catch(() => undefined);
        },
        () => undefined,
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
      );
    };
    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 60_000);
    return () => window.clearInterval(timer);
  }, [data?.worker.availableForWork, data?.worker.locationVerificationStatus]);

  const getGps = () => new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('GPS is not supported on this device.'));
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });

  const createProfile = async () => { try { const pos = await getGps(); await api.post('/workers/register', { skills: selectedSkills, experienceYears: Number(experienceYears), expectedDailyWage: Number(expectedDailyWage), availabilityType: 'daily', workingRadiusKm: Number(workingRadiusKm), location: { type: 'Point', coordinates: [pos.coords.longitude, pos.coords.latitude] } }); await loadData(); toast.success('Worker profile created. Complete KYC for verification.'); } catch (err: unknown) { const e = err as { response?: { data?: { message?: string } } }; toast.error(e.response?.data?.message || (err instanceof Error ? err.message : 'Registration failed.')); } };

  const updateGps = async () => {
    setLocationUpdating(true);
    try {
      const pos = await getGps();
      await api.patch('/workers/me', { location: { type: 'Point', coordinates: [pos.coords.longitude, pos.coords.latitude] } });
      await loadData();
      toast.success('GPS submitted. Admin approval is required before you appear in Find Worker.');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message || (err instanceof Error ? err.message : 'GPS update failed.'));
    } finally { setLocationUpdating(false); }
  };

  const toggleOnline = async () => {
    try {
      const res = await api.patch('/workers/availability');
      toast.success(res.data.availableForWork ? 'You are now online for work.' : 'You are now offline.');
      await loadData();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message || 'Could not update online status.');
    }
  };

  const saveWorkSettings = async () => {
    setSaving(true);
    try {
      await api.patch('/workers/me', {
        skills: selectedSkills,
        experienceYears: Number(experienceYears),
        expectedDailyWage: Number(expectedDailyWage),
        workingRadiusKm: Number(workingRadiusKm),
      });
      await loadData();
      toast.success('Worker profile updated.');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message || 'Could not save profile.');
    } finally { setSaving(false); }
  };

  if (loading) return <div className="p-6 text-sm text-slate-500">Loading your Worker workspace...</div>;
  if (!data) return <Card className="space-y-5 p-6"><h1 className="text-xl font-bold text-brand-navy">Create your Worker profile</h1><p className="text-sm text-slate-500">Select your work skills, experience, expected wage and travel range. GPS is required to discover nearby work.</p><div className="flex flex-wrap gap-2">{skills.map((skill) => { const active = selectedSkills.includes(skill._id); return <button key={skill._id} type="button" onClick={() => setSelectedSkills((old) => active ? old.filter((id) => id !== skill._id) : [...old, skill._id])} className={'rounded-full border px-3 py-2 text-sm ' + (active ? 'border-brand-orange bg-orange-50 text-brand-orange' : 'border-slate-200')}>{skill.name}</button>; })}</div><div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Experience years<input className="mt-1 w-full rounded-xl border p-2" type="number" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} /></label><label className="text-sm">Daily wage ₹<input className="mt-1 w-full rounded-xl border p-2" type="number" value={expectedDailyWage} onChange={(e) => setExpectedDailyWage(e.target.value)} /></label><label className="text-sm">Travel range km<input className="mt-1 w-full rounded-xl border p-2" type="number" min="1" max="100" value={workingRadiusKm} onChange={(e) => setWorkingRadiusKm(e.target.value)} /></label></div><Button onClick={createProfile} disabled={selectedSkills.length === 0}>Create worker profile using GPS</Button></Card>;

  const worker = data.worker;
  const balance = data.wallet?.balance || 0;
  const transactions = data.wallet?.transactions || [];
  const approvedKyc = (worker.kycDocuments || []).filter((doc) => doc.status === 'approved').length;
  const totalKyc = (worker.kycDocuments || []).length;

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl bg-gradient-to-r from-brand-navy to-slate-800 p-5 text-white shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-orange-300">ServDeal Worker Partner</p><h1 className="mt-2 text-2xl font-bold sm:text-3xl">Your work. Your skills. Your growth.</h1><p className="mt-2 max-w-xl text-sm text-white/70">Manage your profile, find nearby jobs and track your earnings from one place.</p></div>
          <div className="rounded-2xl bg-white/10 p-3"><Briefcase className="h-8 w-8 text-orange-300" /></div>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <span className={worker.availableForWork ? 'rounded-full bg-emerald-400/20 px-3 py-1.5 text-sm font-semibold text-emerald-200' : 'rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold text-white/70'}>{worker.availableForWork ? '● ONLINE — Available for work' : '○ OFFLINE — Hidden from new work'}</span>
          <Button onClick={toggleOnline} disabled={!worker.availableForWork && (worker.verificationStatus !== 'verified' || worker.locationVerificationStatus !== 'verified')} className="bg-brand-orange text-white hover:bg-orange-600">{worker.availableForWork ? 'Go Offline' : 'Go Online'}</Button>
          <Link href="/worker/jobs" className="inline-flex items-center gap-1 rounded-xl border border-white/25 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">Find jobs <ArrowUpRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Wallet balance', value: '₹' + balance.toLocaleString('en-IN'), icon: Wallet, color: 'bg-emerald-50 text-emerald-700', href: '/worker/earnings' },
          { label: 'Completed work', value: String(worker.completedWorkCount || 0), icon: CheckCircle2, color: 'bg-blue-50 text-blue-700', href: '/worker/bookings' },
          { label: 'Experience', value: (worker.experienceYears || 0) + ' years', icon: Clock3, color: 'bg-orange-50 text-orange-700', href: '/worker/profile' },
          { label: 'Worker rating', value: worker.ratingAvg ? worker.ratingAvg.toFixed(1) + ' / 5' : 'New worker', icon: Star, color: 'bg-violet-50 text-violet-700', href: '/worker/reviews' },
        ].map((stat) => <Link href={stat.href} key={stat.label}><Card className="h-full p-5 transition hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-center justify-between"><div><p className="text-xs text-slate-500">{stat.label}</p><p className="mt-1 text-2xl font-bold text-brand-navy">{stat.value}</p></div><div className={'rounded-xl p-3 ' + stat.color}><stat.icon className="h-5 w-5" /></div></div></Card></Link>)}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.25fr_.75fr]">
        <Card className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3"><div><h2 className="font-bold text-brand-navy">Work preferences</h2><p className="text-sm text-slate-500">Choose what work you do and how far you can travel.</p></div><Link href="/worker/profile" className="text-sm font-semibold text-brand-orange">Full profile</Link></div>
          <div><label className="mb-2 block text-sm font-medium text-slate-700">Your skills ({selectedSkills.length} selected)</label><div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">{skills.map((skill) => { const active = selectedSkills.includes(skill._id); return <button key={skill._id} type="button" onClick={() => setSelectedSkills((old) => active ? old.filter((id) => id !== skill._id) : [...old, skill._id])} className={'rounded-full border px-3 py-1.5 text-xs ' + (active ? 'border-brand-orange bg-orange-50 font-semibold text-brand-orange' : 'border-slate-200 text-slate-600')}>{skill.name}</button>; })}</div></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-medium text-slate-600">Experience (years)<input className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm" type="number" min="0" max="60" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} /></label>
            <label className="text-xs font-medium text-slate-600">Daily wage (₹)<input className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm" type="number" min="0" value={expectedDailyWage} onChange={(e) => setExpectedDailyWage(e.target.value)} /></label>
            <label className="text-xs font-medium text-slate-600">Travel range (km)<input className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm" type="number" min="1" max="100" value={workingRadiusKm} onChange={(e) => setWorkingRadiusKm(e.target.value)} /></label>
          </div>
          <Button onClick={saveWorkSettings} disabled={saving}>{saving ? 'Saving...' : 'Save work preferences'}</Button>
        </Card>

        <Card className="space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-2"><MapPin className="h-5 w-5 text-brand-orange" /><h2 className="font-bold text-brand-navy">Work location & travel</h2></div>
          <p className="text-sm text-slate-500">Submit your GPS for Admin approval. Only verified workers who are online and sending a recent location appear in customer Find Worker.</p>
          <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Preferred work area</p><p className="mt-1 font-semibold text-brand-navy">{worker.address?.city || 'City not added'}{worker.address?.state ? ', ' + worker.address.state : ''}</p><p className="mt-2 text-xs text-slate-500">Search radius</p><p className="font-semibold text-brand-navy">{worker.workingRadiusKm || 10} km</p><p className="mt-2 text-xs text-slate-500">GPS approval: <strong className="capitalize">{worker.locationVerificationStatus || 'pending'}</strong></p><p className="mt-1 text-xs text-slate-500">Submitted GPS: {worker.pendingLocation?.coordinates ? 'Awaiting Admin review' : worker.location?.coordinates ? 'Approved' : 'Not submitted'}</p></div>
          <Button variant="outline" onClick={updateGps} disabled={locationUpdating} className="w-full"><Navigation className="mr-2 h-4 w-4" />{locationUpdating ? 'Updating GPS...' : 'Refresh current GPS'}</Button>
          <p className="text-xs text-slate-500">GPS access is requested when you refresh location. When online, this dashboard sends a location heartbeat every minute. If heartbeats stop for 5 minutes, you are automatically hidden from Find Worker results.</p>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-5 sm:p-6"><div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-brand-orange" /><h2 className="font-bold text-brand-navy">Profile & KYC status</h2></div><div className="mt-4 space-y-3 text-sm"><div className="flex justify-between"><span className="text-slate-500">Worker verification</span><span className="font-semibold capitalize">{worker.verificationStatus || 'pending'}</span></div><div className="flex justify-between"><span className="text-slate-500">GPS location approval</span><span className="font-semibold capitalize">{worker.locationVerificationStatus || 'pending'}</span></div><div className="flex justify-between"><span className="text-slate-500">KYC documents approved</span><span className="font-semibold">{approvedKyc}/{totalKyc}</span></div><div className="flex justify-between"><span className="text-slate-500">Bank verification</span><span className="font-semibold capitalize">{worker.bankDetails?.verificationStatus || 'not submitted'}</span></div></div><Link href="/worker/profile"><Button variant="outline" className="mt-5 w-full">Complete profile & documents</Button></Link></Card>
        <Card className="p-5 sm:p-6"><div className="flex items-center gap-2"><FileBadge className="h-5 w-5 text-brand-orange" /><h2 className="font-bold text-brand-navy">Experience certificates</h2></div><p className="mt-2 text-sm text-slate-500">Download a ServDeal work experience record when your profile meets the selected duration.</p><div className="mt-4 grid grid-cols-2 gap-2">{[['6 Months','6-months'],['1 Year','1-year'],['5 Years','5-years'],['10 Years','10-years']].map(([label, period]) => <a key={period} href={'/api/v1/workers/certificates/' + period} className="rounded-xl border border-slate-200 px-3 py-2 text-center text-sm font-semibold text-brand-navy hover:border-brand-orange">{label}</a>)}</div></Card>
      </div>

      <Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="font-bold text-brand-navy">Recent wallet activity</h2><Link href="/worker/earnings" className="text-sm font-semibold text-brand-orange">View all</Link></div><div className="mt-3 divide-y divide-slate-100">{transactions.slice(0, 5).map((tx) => <div key={tx.transactionId} className="flex items-center justify-between gap-3 py-3 text-sm"><div><p className="font-medium text-slate-700">{tx.description || tx.type}</p><p className="text-xs text-slate-400">{new Date(tx.createdAt).toLocaleDateString('en-IN')} · {tx.status}</p></div><span className={tx.type === 'credit' ? 'font-semibold text-emerald-600' : 'font-semibold text-slate-700'}>{tx.type === 'credit' ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}</span></div>)}{transactions.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No wallet transactions yet.</p>}</div></Card>
    </div>
  );
}
