'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import api from '@/lib/api';
import { ArrowRight, Users } from 'lucide-react';

type WorkerSkill = { _id: string; name: string; category?: string; icon?: string };

export function WorkerServices() {
  const { data = [], isLoading, isError } = useQuery({
    queryKey: ['worker-skill-catalogue'],
    queryFn: async () => {
      const response = await api.get('/skills', { params: { kind: 'worker' } });
      return (response.data?.skills || []) as WorkerSkill[];
    },
    staleTime: 60_000,
  });
  const skills = data.filter((skill) => skill._id && skill.name).slice(0, 12);

  return (
    <section className="py-9 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="rounded-[28px] bg-[#0b1f4d] p-5 text-white sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.18em] text-orange-200">Hire skilled workers</p>
              <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Need a helping hand?</h2>
              <p className="mt-2 max-w-xl text-sm text-white/75">Find available, verified workers for daily work, one-time tasks and regular help.</p>
            </div>
            <Link href="/workers/find" className="inline-flex w-fit items-center gap-2 rounded-full bg-orange-600 px-5 py-3 text-sm font-bold text-white hover:bg-orange-700">Find a worker <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {isError ? <p className="mt-6 rounded-xl bg-white/10 p-4 text-sm text-white/80">Worker services are temporarily unavailable.</p> : isLoading ? (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-white/10" />)}</div>
          ) : skills.length ? (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {skills.map((skill) => <Link key={skill._id} href={`/workers/find?skillId=${encodeURIComponent(skill._id)}`} className="group flex min-h-20 items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-3 transition hover:border-orange-300/70 hover:bg-white/15">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/20 text-orange-200"><Users className="h-5 w-5" /></span>
                <span className="min-w-0"><strong className="block line-clamp-2 text-sm">{skill.name}</strong><small className="mt-1 block text-xs text-white/60">{skill.category || 'Skilled work'}</small></span>
                <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-white/50 transition group-hover:translate-x-1 group-hover:text-orange-200" />
              </Link>)}
            </div>
          ) : <p className="mt-6 rounded-xl bg-white/10 p-4 text-sm text-white/80">Worker skills will appear here as the active worker catalogue is available.</p>}
        </div>
      </div>
    </section>
  );
}
