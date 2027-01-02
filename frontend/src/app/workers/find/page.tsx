'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { BRAND } from '@/lib/constants';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import NearbyWorkersMap from '@/components/workers/NearbyWorkersMap';
import toast from 'react-hot-toast';
import { MapPin, Search, Star, ShieldCheck, UserRound, ArrowRight } from 'lucide-react';

type Skill = { _id: string; name: string; category?: string; image?: string };
type Worker = {
  _id: string;
  user?: { name?: string; avatar?: string; city?: string };
  skills: Skill[];
  experienceYears?: number;
  expectedDailyWage?: number;
  expectedMonthlySalary?: number;
  profilePicture?: string;
  ratingAvg?: number;
  ratingCount?: number;
  completedWorkCount?: number;
  distanceKm?: number;
  mapLocation?: { lat: number; lng: number; precision: 'approximate' };
  online?: boolean;
  bio?: string;
};
type Coordinates = { lat: number; lng: number };

function FindWorkersContent() {
  const params = useSearchParams();
  const initialSkillId = params.get('skillId') || '';
  const { user, isLoggedIn, isInitializing } = useAuth();
  const router = useRouter();
  const [skills, setSkills] = useState<Skill[]>([]);
  const [skillId, setSkillId] = useState(initialSkillId);
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [selectedWorker, setSelectedWorker] = useState<Worker | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const [workType, setWorkType] = useState('one-time');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (isInitializing) return;
    if (!isLoggedIn) {
      router.replace('/login?redirect=%2Fworkers%2Ffind');
      return;
    }
    if (user?.role !== 'customer') {
      router.replace(user?.role === 'provider' ? '/provider/dashboard' : user?.role === 'worker' ? '/worker' : '/');
    }
  }, [isInitializing, isLoggedIn, user?.role, router]);

  useEffect(() => {
    if (!isLoggedIn || user?.role !== 'customer') return;
    api.get('/skills', { params: { kind: 'worker' } })
      .then((response) => setSkills(response.data?.skills || []))
      .catch(() => toast.error('Could not load worker skills.'));
  }, [isLoggedIn, user?.role]);

  const loadNearby = useCallback(async (location: Coordinates, selectedSkill = skillId) => {
    setLoading(true);
    try {
      const response = await api.get('/workers/nearby', {
        params: { lat: location.lat, lng: location.lng, radiusKm: 20, ...(selectedSkill ? { skillId: selectedSkill } : {}) },
      });
      setWorkers(response.data?.workers || []);
      if (!response.data?.workers?.length) toast('No verified available workers found within 20 km.', { icon: '📍' });
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || 'Could not find nearby workers.');
    } finally { setLoading(false); }
  }, [skillId]);

  const useMyLocation = () => {
    if (!navigator.geolocation) { toast.error('Location is not supported on this device.'); return; }
    setLocationLoading(true);
    navigator.geolocation.getCurrentPosition((position) => {
      const next = { lat: position.coords.latitude, lng: position.coords.longitude };
      setCoords(next);
      setLocationLoading(false);
      void loadNearby(next);
    }, () => {
      setLocationLoading(false);
      toast.error('Allow location access to find workers near you.');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  };

  const visibleWorkers = useMemo(() => workers.filter((worker) => !skillId || worker.skills?.some((skill) => skill._id === skillId)), [workers, skillId]);

  const openHire = (worker: Worker) => {
    if (!isLoggedIn) {
      window.location.href = '/login?redirect=%2Fworkers%2Ffind';
      return;
    }
    if (user?.role !== 'customer') {
      toast.error('Please sign in with a customer account to hire a worker.');
      return;
    }
    setSelectedWorker(worker);
    const matchedSkill = worker.skills?.find((skill) => skill._id === skillId) || worker.skills?.[0];
    setTitle(matchedSkill ? matchedSkill.name + ' work' : 'Work request');
    setDescription('');
    setBudget(String(worker.expectedDailyWage || ''));
  };

  const sendRequest = async () => {
    if (!selectedWorker || !coords) { toast.error('Find workers using your current location first.'); return; }
    const matchedSkill = selectedWorker.skills?.find((skill) => skill._id === skillId) || selectedWorker.skills?.[0];
    if (!matchedSkill) { toast.error('This worker has no active skill listed.'); return; }
    if (!title.trim()) { toast.error('Enter the work you need done.'); return; }
    setSending(true);
    try {
      await api.post('/workers/hire-requests', {
        workerId: selectedWorker._id,
        skillId: matchedSkill._id,
        title: title.trim(),
        description: description.trim(),
        budget: Number(budget || 0),
        workType,
        city: selectedWorker.user?.city || BRAND.defaultCity,
        location: { type: 'Point', coordinates: [coords.lng, coords.lat] },
      });
      toast.success('Work request sent. You will be notified when the worker responds.');
      setSelectedWorker(null);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err.response?.data?.message || 'Could not send work request.');
    } finally { setSending(false); }
  };

  if (isInitializing || !isLoggedIn || user?.role !== 'customer') {
    return <div className="min-h-[60vh] bg-slate-50 px-4 py-16 text-center text-sm text-slate-600">Customer account required. Redirecting to the appropriate page…</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="mx-auto max-w-6xl px-4 lg:px-6">
        <div className="rounded-3xl bg-[#0b1f4d] p-6 text-white sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-orange-200">ServDeal worker marketplace</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Hire a skilled worker near you</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/75">Find available, admin-verified workers for one-time tasks, daily work or regular help. Your exact location and contact details are not shown publicly.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-white/75">What kind of worker do you need?</span>
              <select value={skillId} onChange={(event) => setSkillId(event.target.value)} className="w-full rounded-xl border border-white/20 bg-white px-3 py-3 text-sm text-slate-900">
                <option value="">All worker skills</option>
                {skills.map((skill) => <option key={skill._id} value={skill._id}>{skill.name}</option>)}
              </select>
            </label>
            <div className="flex items-end">
              <Button onClick={useMyLocation} disabled={locationLoading || loading} className="w-full bg-orange-600 hover:bg-orange-700 sm:w-auto">
                <MapPin className="mr-2 h-4 w-4" />{locationLoading ? 'Finding location...' : loading ? 'Searching...' : 'Find nearby workers'}
              </Button>
            </div>
          </div>
          {coords && <p className="mt-3 text-xs text-white/65">Showing verified workers within 20 km of your current location.</p>}
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-bold text-brand-navy">Available workers</h2><p className="mt-1 text-sm text-slate-500">{visibleWorkers.length} matching profiles</p></div>
          {isLoggedIn && user?.role === 'customer' && <Link href="/dashboard/worker-requests" className="text-sm font-semibold text-orange-700">My work requests <ArrowRight className="inline h-4 w-4" /></Link>}
        </div>

        {!coords && <Card className="mt-4 p-8 text-center"><MapPin className="mx-auto h-9 w-9 text-orange-500" /><p className="mt-3 font-semibold text-brand-navy">Share your location to see nearby workers</p><p className="mt-1 text-sm text-slate-500">Only approximate distance is shown. Your exact GPS coordinates remain private.</p><Button onClick={useMyLocation} disabled={locationLoading} className="mt-4">{locationLoading ? 'Getting location...' : 'Use my location'}</Button></Card>}

        {coords && loading && <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-64 animate-pulse rounded-2xl bg-white" />)}</div>}
        {coords && !loading && visibleWorkers.length > 0 && <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleWorkers.map((worker) => <Card key={worker._id} className="overflow-hidden p-5">
            <div className="flex items-center gap-3">
              {worker.profilePicture || worker.user?.avatar ? <img src={worker.profilePicture || worker.user?.avatar} alt="" className="h-14 w-14 rounded-full object-cover" /> : <div className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-50 text-orange-700"><UserRound className="h-7 w-7" /></div>}
              <div className="min-w-0"><h3 className="truncate font-bold text-brand-navy">{worker.user?.name || 'Verified worker'}</h3><p className="text-xs text-slate-500">{worker.user?.city || 'Nearby'} · {worker.distanceKm ?? '—'} km away</p><p className="mt-1 flex items-center gap-1 text-xs text-amber-600"><Star className="h-3.5 w-3.5 fill-current" />{Number(worker.ratingAvg || 0).toFixed(1)} ({worker.ratingCount || 0} reviews)</p></div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">{worker.skills?.map((skill) => <span key={skill._id} className="inline-flex items-center gap-1.5 overflow-hidden rounded-full bg-orange-50 pr-2.5 text-xs font-medium text-orange-800">{skill.image && <img src={skill.image} alt="" className="h-7 w-7 object-cover" />}{skill.name}</span>)}</div>
            <p className="mt-3 line-clamp-2 min-h-10 text-sm text-slate-600">{worker.bio || worker.experienceYears + ' years of work experience'}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-sm">
              <div><p className="text-xs text-slate-500">Experience</p><strong className="text-brand-navy">{worker.experienceYears || 0} years</strong></div>
              <div><p className="text-xs text-slate-500">Expected daily wage</p><strong className="text-brand-navy">₹{worker.expectedDailyWage || 'Ask worker'}</strong></div>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-green-700"><ShieldCheck className="h-4 w-4" />Admin verified · Available</div>
            <div className="mt-4 grid grid-cols-2 gap-2"><Link href={`/dashboard/workers/${worker._id}`} className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-brand-navy hover:bg-slate-50">View profile</Link><Button onClick={() => openHire(worker)} className="w-full bg-orange-600 hover:bg-orange-700">Request worker</Button></div>
          </Card>)}
        </div>}
        {coords && !loading && visibleWorkers.length === 0 && <Card className="mt-5 p-8 text-center"><Search className="mx-auto h-9 w-9 text-slate-300" /><p className="mt-3 font-semibold text-brand-navy">No online verified workers found</p><p className="mt-1 text-sm text-slate-500">Only active, GPS-approved workers currently online within 20 km are shown. Try another skill or check again later.</p></Card>}
        {coords && !loading && <NearbyWorkersMap center={coords} workers={visibleWorkers} />}
      </div>

      {selectedWorker && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4" onClick={() => setSelectedWorker(null)}>
        <div role="dialog" aria-modal="true" aria-labelledby="hire-worker-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-orange-700">New work request</p><h2 id="hire-worker-title" className="mt-1 text-xl font-bold text-brand-navy">Request {selectedWorker.user?.name || 'worker'}</h2></div><button onClick={() => setSelectedWorker(null)} className="rounded-full px-3 py-1 text-slate-500 hover:bg-slate-100" aria-label="Close">✕</button></div>
          <div className="mt-5 space-y-4">
            <label className="block text-sm font-medium text-slate-700">Work title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5" placeholder="e.g. Need a carpenter for a door" /></label>
            <label className="block text-sm font-medium text-slate-700">Details<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5" placeholder="Describe the work, preferred time and any important details." /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium text-slate-700">Work type<select value={workType} onChange={(event) => setWorkType(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5"><option value="one-time">One-time</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="part-time">Part-time</option><option value="full-time">Full-time</option></select></label>
              <label className="block text-sm font-medium text-slate-700">Budget ₹<input type="number" min="0" max="10000000" value={budget} onChange={(event) => setBudget(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5" placeholder="Optional" /></label>
            </div>
          </div>
          <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">The worker will receive your request. Contact details are shared only after the worker accepts. Agree on the final price and work scope before starting.</p>
          <div className="mt-5 flex gap-3"><Button variant="outline" onClick={() => setSelectedWorker(null)} className="flex-1">Cancel</Button><Button onClick={sendRequest} disabled={sending} className="flex-1 bg-orange-600 hover:bg-orange-700">{sending ? 'Sending...' : 'Send request'}</Button></div>
        </div>
      </div>}
    </div>
  );
}

export default function FindWorkersPage() {
  return <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading worker marketplace...</div>}><FindWorkersContent /></Suspense>;
}
