'use client';

import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { Users, ShieldCheck } from 'lucide-react';
import { ServiceIcon } from '@/components/services/ServiceIcon';

type WorkerSkill = { _id: string; name: string; category?: string; icon?: string };

function iconFor(skill: WorkerSkill) {
  if (skill.icon) return skill.icon;
  const value = `${skill.name} ${skill.category || ''}`.toLowerCase();
  if (/farm|agri|crop|harvest|tractor|kheti|garden|mali|बुवाई|खेती|कृषि|फसल|माली/.test(value)) return 'Sprout';
  if (/electric|wiring|इलेक्ट्रीशियन|बिजली/.test(value)) return 'Zap';
  if (/plumb|pipe|प्लंबर|नल/.test(value)) return 'Wrench';
  if (/clean|सफाई|housekeep|कचरा/.test(value)) return 'Sparkles';
  if (/cook|cater|भोजन|रसोइया|वेटर|प्रसाद/.test(value)) return 'ChefHat';
  if (/driver|transport|लोडिंग|ड्राइवर|डिलीवरी|मूविंग/.test(value)) return 'Truck';
  if (/build|mason|construction|राजमिस्त्री|मजदूर|बेलदार|ईंट|प्लास्टर/.test(value)) return 'HardHat';
  if (/paint|पेंट/.test(value)) return 'Paintbrush';
  if (/carpent|बढ़ई|लकड़ी/.test(value)) return 'Hammer';
  if (/weld|वेल्ड/.test(value)) return 'Flame';
  if (/care|बुजुर्ग|बच्चों|nurs/.test(value)) return 'Heart';
  if (/security|guard|चौकीदार|गार्ड/.test(value)) return 'Shield';
  if (/temple|मंदिर|पूजा|धार्मिक/.test(value)) return 'Landmark';
  if (/pack|warehouse|गोदाम|पैकिंग/.test(value)) return 'Package';
  return 'Users';
}

export function WorkerServices() {
  const { data = [], isLoading, isError } = useQuery({
    queryKey: ['worker-skill-catalogue'],
    queryFn: async () => {
      const response = await api.get('/skills', { params: { kind: 'worker' } });
      return (response.data?.skills || []) as WorkerSkill[];
    },
    staleTime: 60_000,
  });
  const skills = data.filter((skill) => skill._id && skill.name);
  const featuredSkills = skills.slice(0, 12);

  return (
    <section aria-labelledby="worker-services-heading" className="bg-[#f7f8fb] py-9 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_16px_45px_rgba(11,31,77,.06)] sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-orange-700"><Users className="h-4 w-4" /> ServDeal worker marketplace</p>
              <h2 id="worker-services-heading" className="mt-2 text-2xl font-extrabold tracking-tight text-[#0b1f4d] sm:text-3xl">Worker skills</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Explore the work categories supported by ServDeal. Find nearby workers from your customer dashboard.</p>
              <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Verified profiles</span>
                {!isLoading && !isError && <span>{skills.length} worker skills listed</span>}
              </div>
            </div>
          </div>

          {isError ? <p role="status" className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Worker skills are temporarily unavailable. Please try again shortly.</p> : isLoading ? (
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{Array.from({ length: 12 }).map((_, i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-100" />)}</div>
          ) : featuredSkills.length ? (
            <>
              <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {featuredSkills.map((skill, index) => (
                  <div key={skill._id} className="flex min-h-32 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-[#fbfcff] px-3 py-4 text-center">
                    <ServiceIcon name={iconFor(skill)} className={`h-14 w-14 rounded-2xl ${['bg-sky-100 text-sky-700','bg-amber-100 text-amber-700','bg-emerald-100 text-emerald-700','bg-violet-100 text-violet-700','bg-rose-100 text-rose-700','bg-cyan-100 text-cyan-700'][index % 6]}`} iconClassName="h-7 w-7" />
                    <strong className="mt-3 line-clamp-2 text-sm leading-5 text-slate-800">{skill.name}</strong>
                    <span className="mt-1 line-clamp-1 text-[11px] text-slate-500">{skill.category || 'Worker service'}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row">
                <p className="text-sm text-slate-500">Showing {featuredSkills.length} featured skills from the worker catalogue ({skills.length} total).</p>
              </div>
            </>
          ) : <p className="mt-6 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Worker skills will appear here when the active worker catalogue is available.</p>}
        </div>
      </div>
    </section>
  );
}
