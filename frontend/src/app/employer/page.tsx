'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

type Skill = {
  _id: string;
  name: string;
};

type PostedJob = { _id: string; title: string; status: string; workerCount: number; hiredWorkers?: { _id: string; user?: { name?: string } }[]; applicants?: { _id: string; user?: { name?: string; phone?: string; city?: string }; experienceYears?: number; expectedDailyWage?: number }[]; };

type Worker = {
  _id: string;
  user?: {
    name?: string;
    phone?: string;
    city?: string;
  };
  experienceYears?: number;
  expectedDailyWage?: number;
  ratingAvg?: number;
  location?: { coordinates?: number[] };
};

const NearbyMap = dynamic(
  () => import('@/components/maps/NearbyMap').then((mod) => mod.NearbyMap),
  { ssr: false }
);

export default function EmployerPage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [postedJobs, setPostedJobs] = useState<PostedJob[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [companyName, setCompanyName] = useState('');
  const [employerRegistered, setEmployerRegistered] = useState(false);
  const [jobTitle, setJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [budgetMin, setBudgetMin] = useState('500');
  const [budgetMax, setBudgetMax] = useState('1200');
  const [city, setCity] = useState('');
  const [employerLocation, setEmployerLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [message, setMessage] = useState('');

  const loadPageData = async () => {
    const [skillsRes, employerRes] = await Promise.all([
      api.get('/skills'),
      api.get('/employers/me').catch(() => null),
    ]);
    setSkills(skillsRes.data.skills || []);
    setEmployerRegistered(Boolean(employerRes?.data?.employer));
    if (employerRes?.data?.employer) {
      const jobsRes = await api.get('/jobs/mine');
      setPostedJobs(jobsRes.data.jobs || []);
    } else {
      setPostedJobs([]);
    }

    if (!navigator.geolocation) {
      setWorkers([]);
      setMessage('This device does not support location. Enter your city and try again on a GPS-enabled device.');
      return;
    }

    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 60000,
      });
    });
    const location = { lat: position.coords.latitude, lng: position.coords.longitude };
    setEmployerLocation(location);
    const workersRes = await api.get(
      `/workers/nearby?lng=${location.lng}&lat=${location.lat}&radiusKm=20`
    );
    setWorkers(workersRes.data.workers || []);
    setMessage('');
  };

  useEffect(() => {
    loadPageData().catch(() => setMessage('Could not load employer dashboard data.'));
  }, []);

  const registerEmployer = async () => {
    if (!companyName.trim()) {
      toast.error('Please enter company or hirer name.');
      return;
    }

    try {
      await api.post('/employers/register', {
        companyName,
        employerType: 'business',
      });
      setEmployerRegistered(true);
      setMessage('Employer profile created successfully.');
      toast.success('Employer profile created successfully.');
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      const errMsg = error.response?.data?.message || 'Employer profile creation failed.';
      setMessage(errMsg);
      toast.error(errMsg);
    }
  };

  const postJob = async () => {
    if (!employerRegistered) {
      toast.error('Create your employer profile before posting a job.');
      return;
    }
    if (!jobTitle.trim()) {
      toast.error('Job title is required.');
      return;
    }
    if (!city.trim()) {
      toast.error('Please enter the job location city.');
      return;
    }
    if (!employerLocation) {
      toast.error('Refresh and allow GPS location before posting a nearby job.');
      return;
    }
    if (Number(budgetMin) <= 0 || Number(budgetMax) <= 0 || Number(budgetMax) < Number(budgetMin)) {
      toast.error('Please enter a valid budget range.');
      return;
    }

    try {
      await api.post('/jobs', {
        title: jobTitle,
        description: jobDescription,
        skills: selectedSkills,
        paymentType: 'daily',
        workType: 'daily',
        budgetMin: Number(budgetMin),
        budgetMax: Number(budgetMax),
        city: city.trim(),
        location: { type: 'Point', coordinates: [employerLocation.lng, employerLocation.lat] },
      });
      setMessage('Job posted successfully.');
      toast.success('Job posted successfully.');
      setJobTitle('');
      setJobDescription('');
      const jobsRes = await api.get('/jobs/mine');
      setPostedJobs(jobsRes.data.jobs || []);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      const errMsg = error.response?.data?.message || 'Job post failed.';
      setMessage(errMsg);
      toast.error(errMsg);
    }
  };

  const hireWorker = async (jobId: string, workerId: string) => {
    try {
      await api.patch(`/jobs/${jobId}/hire/${workerId}`);
      toast.success('Worker hired successfully.');
      const jobsRes = await api.get('/jobs/mine');
      setPostedJobs(jobsRes.data.jobs || []);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message || 'Could not hire this worker.');
    }
  };

  const workerMapPoints = workers
    .map((worker) => {
      const coords = worker.location?.coordinates || [];
      if (coords.length !== 2) return null;
      return {
        id: worker._id,
        label: worker.user?.name || 'Worker',
        lat: Number(coords[1]),
        lng: Number(coords[0]),
        meta: `Rs ${worker.expectedDailyWage || 0}/day`,
      };
    })
    .filter(Boolean) as { id: string; label: string; lat: number; lng: number; meta: string }[];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <Card className="p-6">
        <h1 className="text-2xl font-bold text-brand-navy">Employer Panel</h1>
        <p className="mt-1 text-sm text-slate-600">
          Register employer profile, post jobs, and discover nearby workers.
        </p>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-semibold text-brand-navy">Employer Registration</h2>
        <div className="mt-4 flex gap-3">
          <Input
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Company or hirer name"
          />
          <Button onClick={registerEmployer} disabled={employerRegistered}>{employerRegistered ? 'Employer Profile Created' : 'Create Employer Profile'}</Button>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-semibold text-brand-navy">Post New Job</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Job title" />
          <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Work location city" />
          <Input
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Job description"
          />
          <Input
            value={budgetMin}
            onChange={(e) => setBudgetMin(e.target.value)}
            type="number"
            min={0}
            placeholder="Budget min"
          />
          <Input
            value={budgetMax}
            onChange={(e) => setBudgetMax(e.target.value)}
            type="number"
            min={0}
            placeholder="Budget max"
          />
        </div>
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium text-slate-700">Required Skills</p>
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => {
              const active = selectedSkills.includes(skill._id);
              return (
                <button
                  key={skill._id}
                  type="button"
                  onClick={() =>
                    setSelectedSkills((prev) =>
                      active ? prev.filter((id) => id !== skill._id) : [...prev, skill._id]
                    )
                  }
                  className={`rounded-full border px-3 py-1 text-sm ${
                    active
                      ? 'border-brand-orange bg-orange-50 text-brand-orange'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  {skill.name}
                </button>
              );
            })}
          </div>
        </div>
        <Button className="mt-4" onClick={postJob} disabled={!employerRegistered || !employerLocation}>
          Post Job
        </Button>
        {!employerRegistered && <p className="mt-2 text-xs text-amber-700">Create your employer profile first to enable job posting.</p>}
      </Card>

      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand-navy">My Jobs & Applications</h2>
          <Button variant="outline" onClick={() => loadPageData().catch(() => setMessage('Could not refresh employer data.'))}>Refresh</Button>
        </div>
        {postedJobs.length === 0 ? <p className="text-sm text-slate-500">You have not posted any jobs yet.</p> : (
          <div className="space-y-4">
            {postedJobs.map((job) => (
              <div key={job._id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><p className="font-semibold text-brand-navy">{job.title}</p><p className="text-xs text-slate-500">Status: {job.status} · Hired: {job.hiredWorkers?.length || 0}/{job.workerCount}</p></div>
                  <span className="text-xs text-slate-500">{job.applicants?.length || 0} applications</span>
                </div>
                <div className="mt-3 space-y-2">
                  {(job.applicants || []).map((applicant) => {
                    const hired = (job.hiredWorkers || []).some((worker) => worker._id === applicant._id);
                    const full = (job.hiredWorkers?.length || 0) >= job.workerCount;
                    return <div key={applicant._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3">
                      <div><p className="text-sm font-medium">{applicant.user?.name || 'Applicant'}</p><p className="text-xs text-slate-500">{applicant.user?.city || 'Local'} · {applicant.experienceYears || 0} years · ₹{applicant.expectedDailyWage || 0}/day</p></div>
                      <Button size="sm" variant={hired ? 'outline' : 'primary'} disabled={hired || full || job.status === 'completed' || job.status === 'cancelled'} onClick={() => hireWorker(job._id, applicant._id)}>{hired ? 'Hired' : full ? 'Slots Filled' : 'Hire Worker'}</Button>
                    </div>;
                  })}
                  {!job.applicants?.length && <p className="text-xs text-slate-500">No applications yet.</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand-navy">Nearby Workers</h2>
          <Button variant="outline" onClick={() => loadPageData()}>
            Refresh
          </Button>
        </div>
        <div className="mb-4">
          <NearbyMap points={workerMapPoints} center={employerLocation ? [employerLocation.lat, employerLocation.lng] : workerMapPoints.length ? [workerMapPoints[0].lat, workerMapPoints[0].lng] : [22.9734, 78.6569]} />
        </div>
        <div className="space-y-3">
          {workers.map((worker) => (
            <div key={worker._id} className="rounded-xl border border-slate-200 p-4">
              <p className="font-semibold text-slate-900">{worker.user?.name || 'Worker'}</p>
              <p className="text-sm text-slate-600">
                {worker.user?.city || 'Local area'} · {worker.experienceYears || 0} years experience
              </p>
              <p className="text-xs text-slate-500">
                Expected wage: Rs {worker.expectedDailyWage || 0}/day · Rating: {worker.ratingAvg || 0}
              </p>
            </div>
          ))}
          {workers.length === 0 ? <p className="text-sm text-slate-500">No workers found nearby.</p> : null}
        </div>
      </Card>

      {message ? (
        <Card className="border-l-4 border-brand-orange p-4">
          <p className="text-sm text-slate-700">{message}</p>
        </Card>
      ) : null}
    </div>
  );
}

