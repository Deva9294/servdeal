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

type JobApplicant = {
  _id: string;
  user?: { name?: string; phone?: string; city?: string };
  experienceYears?: number;
  expectedDailyWage?: number;
  ratingAvg?: number;
  skills?: Array<{ name?: string }>;
};

type EmployerJob = {
  _id: string;
  title: string;
  status: string;
  budgetMin?: number;
  budgetMax?: number;
  workerCount?: number;
  applicants?: JobApplicant[];
  acceptedApplicants?: Array<{ _id: string }>;
  rejectedApplicants?: Array<{ _id: string }>;
};

const NearbyMap = dynamic(
  () => import('@/components/maps/NearbyMap').then((mod) => mod.NearbyMap),
  { ssr: false }
);

export default function EmployerPage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [myJobs, setMyJobs] = useState<EmployerJob[]>([]);
  const [updatingApplicant, setUpdatingApplicant] = useState<string | null>(null);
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
    const [skillsRes, employerRes, jobsRes] = await Promise.all([
      api.get('/skills'),
      api.get('/employers/me').catch(() => null),
      api.get('/jobs/mine').catch(() => null),
    ]);
    setSkills(skillsRes.data.skills || []);
    setEmployerRegistered(Boolean(employerRes?.data?.employer));
    setMyJobs((jobsRes?.data?.jobs || []) as EmployerJob[]);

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
      const jobsRes = await api.get('/jobs/mine').catch(() => null);
      setMyJobs((jobsRes?.data?.jobs || []) as EmployerJob[]);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      const errMsg = error.response?.data?.message || 'Job post failed.';
      setMessage(errMsg);
      toast.error(errMsg);
    }
  };

  const updateApplicant = async (jobId: string, workerId: string, action: 'accept' | 'reject') => {
    const key = jobId + ':' + workerId;
    setUpdatingApplicant(key);
    try {
      await api.patch('/jobs/' + jobId + '/applicants/' + workerId, { action });
      toast.success(action === 'accept' ? 'Worker accepted successfully.' : 'Application rejected.');
      const jobsRes = await api.get('/jobs/mine');
      setMyJobs((jobsRes.data.jobs || []) as EmployerJob[]);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message || 'Could not update this application.');
    } finally {
      setUpdatingApplicant(null);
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
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-brand-navy">My Posted Jobs & Applications</h2>
            <p className="text-sm text-slate-500">Review applicants and accept or reject workers for your openings.</p>
          </div>
          <Button size="sm" variant="outline" onClick={async () => {
            const jobsRes = await api.get('/jobs/mine').catch(() => null);
            setMyJobs((jobsRes?.data?.jobs || []) as EmployerJob[]);
          }}>Refresh</Button>
        </div>
        <div className="space-y-4">
          {myJobs.map((job) => {
            const acceptedIds = new Set((job.acceptedApplicants || []).map((item) => item._id));
            const rejectedIds = new Set((job.rejectedApplicants || []).map((item) => item._id));
            return (
              <div key={job._id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-brand-navy">{job.title}</h3>
                    <p className="text-xs text-slate-500">₹{job.budgetMin || 0}–₹{job.budgetMax || 0} · {job.applicants?.length || 0} applicants · {acceptedIds.size}/{job.workerCount || 1} selected</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-600">{job.status}</span>
                </div>
                <div className="mt-3 space-y-2">
                  {(job.applicants || []).map((applicant) => {
                    const accepted = acceptedIds.has(applicant._id);
                    const rejected = rejectedIds.has(applicant._id);
                    const actionKey = job._id + ':' + applicant._id;
                    return (
                      <div key={applicant._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800">{applicant.user?.name || 'Worker applicant'}</p>
                          <p className="text-xs text-slate-500">{applicant.experienceYears || 0} years · ₹{applicant.expectedDailyWage || 0}/day · Rating {Number(applicant.ratingAvg || 0).toFixed(1)}</p>
                          <p className="text-xs text-slate-500">{applicant.skills?.map((skill) => skill.name).filter(Boolean).join(', ') || applicant.user?.city || 'Skills not listed'}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {accepted ? <span className="text-xs font-semibold text-emerald-700">Accepted</span> : rejected ? <span className="text-xs font-semibold text-slate-500">Rejected</span> : (
                            <>
                              <Button size="sm" disabled={updatingApplicant === actionKey || job.status !== 'open'} onClick={() => void updateApplicant(job._id, applicant._id, 'accept')}>Accept</Button>
                              <Button size="sm" variant="outline" disabled={updatingApplicant === actionKey || job.status !== 'open'} onClick={() => void updateApplicant(job._id, applicant._id, 'reject')}>Reject</Button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {!job.applicants?.length && <p className="text-sm text-slate-500">No applications yet.</p>}
                </div>
              </div>
            );
          })}
          {!myJobs.length && <p className="text-sm text-slate-500">You have not posted any jobs yet.</p>}
        </div>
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

