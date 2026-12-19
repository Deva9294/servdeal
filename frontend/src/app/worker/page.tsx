'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Briefcase, CheckCircle2, UserRound } from 'lucide-react';

type Skill = { _id: string; name: string; category: string };
type WorkerProfile = {
  _id: string;
  skills: Skill[];
  experienceYears: number;
  expectedDailyWage: number;
  verificationStatus: string;
  availableForWork: boolean;
};

export default function WorkerPage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [profile, setProfile] = useState<WorkerProfile | null>(null);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [experienceYears, setExperienceYears] = useState('1');
  const [expectedDailyWage, setExpectedDailyWage] = useState('800');
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [locationUpdating, setLocationUpdating] = useState(false);

  const loadData = async () => {
    const skillsRes = await api.get('/skills');
    setSkills(skillsRes.data.skills || []);
    try {
      const profileRes = await api.get('/workers/me');
      const worker = profileRes.data.worker as WorkerProfile;
      setProfile(worker);
      setSelectedSkills((worker.skills || []).map((skill) => skill._id));
      setExperienceYears(String(worker.experienceYears ?? 0));
      setExpectedDailyWage(String(worker.expectedDailyWage ?? 0));
    } catch {
      setProfile(null);
    } finally {
      setPageLoading(false);
    }
  };

  useEffect(() => {
    loadData().catch(() => {
      toast.error('Could not load worker dashboard. Please refresh.');
      setPageLoading(false);
    });
  }, []);

  const refreshLocation = async () => {
    if (!navigator.geolocation) {
      toast.error('GPS location is not supported on this device.');
      return;
    }
    setLocationUpdating(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
      });
      await api.patch('/workers/me', {
        location: {
          type: 'Point',
          coordinates: [position.coords.longitude, position.coords.latitude],
        },
      });
      await loadData();
      toast.success('Your current GPS location has been updated.');
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message || (err instanceof Error ? err.message : 'Could not update GPS location.'));
    } finally {
      setLocationUpdating(false);
    }
  };

  const registerWorker = async () => {
    if (selectedSkills.length === 0) {
      toast.error('Please select at least one skill.');
      return;
    }
    if (!Number.isFinite(Number(experienceYears)) || Number(experienceYears) < 0
      || !Number.isFinite(Number(expectedDailyWage)) || Number(expectedDailyWage) <= 0) {
      toast.error('Enter valid experience and expected daily wage.');
      return;
    }

    try {
      setLoading(true);
      if (!navigator.geolocation) throw new Error('GPS location is not supported on this device.');
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
      });
      await api.post('/workers/register', {
        skills: selectedSkills,
        experienceYears: Number(experienceYears),
        expectedDailyWage: Number(expectedDailyWage),
        availabilityType: 'daily',
        location: {
          type: 'Point',
          coordinates: [position.coords.longitude, position.coords.latitude],
        },
      });
      await loadData();
      toast.success('Worker profile created successfully.');
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message || (err instanceof Error ? err.message : 'Worker profile creation failed.'));
    } finally {
      setLoading(false);
    }
  };

  if (pageLoading) return <div className="p-6 text-sm text-slate-500">Loading worker dashboard...</div>;

  if (profile) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-green-50 p-3 text-green-600"><CheckCircle2 className="h-6 w-6" /></div>
            <div>
              <h1 className="text-2xl font-bold text-brand-navy">Worker Dashboard</h1>
              <p className="text-sm text-slate-600">Your worker profile is registered.</p>
            </div>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div><p className="text-xs text-slate-500">Experience</p><p className="font-semibold">{profile.experienceYears} years</p></div>
            <div><p className="text-xs text-slate-500">Expected wage</p><p className="font-semibold">₹{profile.expectedDailyWage}/day</p></div>
            <div><p className="text-xs text-slate-500">Verification</p><p className="font-semibold capitalize">{profile.verificationStatus}</p></div>
          </div>
          <p className="mt-4 text-sm text-slate-600">Your selected skills: {(profile.skills || []).map((skill) => skill.name).join(', ') || 'Update your profile skills.'}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/worker/jobs"><Button><Briefcase className="mr-2 h-4 w-4" /> Find Jobs</Button></Link>
            <Link href="/worker/profile"><Button variant="outline"><UserRound className="mr-2 h-4 w-4" /> My Profile</Button></Link>
            <Link href="/worker/bookings"><Button variant="outline">My Bookings</Button></Link>
            <Button variant="outline" onClick={refreshLocation} disabled={locationUpdating}>{locationUpdating ? 'Updating GPS...' : 'Refresh GPS Location'}</Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card className="p-6">
        <h1 className="text-2xl font-bold text-brand-navy">Worker Registration</h1>
        <p className="mt-1 text-sm text-slate-600">Create your worker profile to discover suitable jobs near your current location.</p>
      </Card>
      <Card className="space-y-4 p-6">
        <h2 className="text-lg font-semibold text-brand-navy">Experience & Expected Wage</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} type="number" min={0} placeholder="Experience years" />
          <Input value={expectedDailyWage} onChange={(e) => setExpectedDailyWage(e.target.value)} type="number" min={1} placeholder="Expected daily wage (₹)" />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Select your skills</p>
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => {
              const active = selectedSkills.includes(skill._id);
              return (
                <button key={skill._id} type="button" onClick={() => setSelectedSkills((prev) => active ? prev.filter((id) => id !== skill._id) : [...prev, skill._id])}
                  className={`rounded-full border px-3 py-1.5 text-sm ${active ? 'border-brand-orange bg-orange-50 text-brand-orange' : 'border-slate-200 text-slate-700'}`}>
                  {skill.name}
                </button>
              );
            })}
            {skills.length === 0 && <p className="text-sm text-slate-500">No skills are available yet. Please contact support.</p>}
          </div>
        </div>
        <Button onClick={registerWorker} disabled={loading || skills.length === 0}>{loading ? 'Saving...' : 'Create Worker Profile'}</Button>
      </Card>
    </div>
  );
}
