'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Briefcase, Calendar, IndianRupee, RefreshCw } from 'lucide-react';

type Application = {
  _id: string;
  title: string;
  description?: string;
  city?: string;
  status: string;
  applicationStatus?: 'pending' | 'accepted' | 'rejected';
  workType: string;
  paymentType: string;
  budgetMin?: number;
  budgetMax?: number;
  createdAt?: string;
  employer?: { companyName?: string };
};

export default function WorkerApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);

  const loadApplications = async () => {
    setLoading(true);
    try {
      const res = await api.get('/workers/applications');
      setApplications(res.data.applications || []);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message || 'Could not load your job applications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApplications();
  }, []);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-navy">My Job Applications</h2>
          <p className="text-sm text-slate-500">Jobs you have applied for and their current status.</p>
        </div>
        <Button variant="outline" size="sm" onClick={loadApplications} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-slate-500">Loading your applications...</Card>
      ) : applications.length === 0 ? (
        <Card className="p-8 text-center">
          <Briefcase className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-medium text-brand-navy">No applications yet</p>
          <p className="mt-1 text-sm text-slate-500">Find a suitable nearby job and apply to see it here.</p>
        </Card>
      ) : (
        <div className="grid gap-4">
          {applications.map((application) => (
            <Card key={application._id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-5 w-5 text-brand-orange" />
                    <span className="font-semibold text-brand-navy">{application.title}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{application.description || 'No description provided.'}</p>
                  <p className="mt-2 text-xs text-slate-500">{application.employer?.companyName || 'Employer'} · {application.city || 'Location not specified'}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${application.applicationStatus === 'accepted' ? 'bg-green-50 text-green-700' : application.applicationStatus === 'rejected' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>
                  {application.applicationStatus === 'accepted' ? 'Accepted' : application.applicationStatus === 'rejected' ? 'Not selected' : 'Awaiting response'}
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium capitalize text-slate-600">Job: {application.status}</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
                <span className="flex items-center gap-1"><IndianRupee className="h-3 w-3" /> ₹{application.budgetMin || 0} – ₹{application.budgetMax || 0}</span>
                <span>{application.workType} · {application.paymentType}</span>
                {application.createdAt ? <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> Applied job posted {new Date(application.createdAt).toLocaleDateString('en-IN')}</span> : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
