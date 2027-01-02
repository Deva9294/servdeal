'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { ArrowRight, ShieldCheck, Users } from 'lucide-react';

type WorkerSkill = { _id: string; name: string; category?: string; icon?: string; image?: string };

function photoFor(skill: WorkerSkill) {
  if (skill.image) return skill.image;
  const key = `${skill.name} ${skill.category || ''}`.toLowerCase();
  if (/farm|agri|crop|harvest|tractor|kheti|garden|mali|खेती|कृषि|फसल/.test(key)) return 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=720&q=82';
  if (/electric|wiring|इलेक्ट्रीशियन|बिजली/.test(key)) return 'https://images.unsplash.com/photo-1621905251189-236bf8be1a1a?auto=format&fit=crop&w=720&q=82';
  if (/plumb|pipe|प्लंबर|नल/.test(key)) return 'https://images.unsplash.com/photo-1607472586893-edb57bdc0e39?auto=format&fit=crop&w=720&q=82';
  if (/clean|सफाई|housekeep|कचरा/.test(key)) return 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=720&q=82';
  if (/cook|cater|भोजन|रसोइया|वेटर/.test(key)) return 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=720&q=82';
  if (/driver|transport|लोडिंग|ड्राइवर|डिलीवरी|moving/.test(key)) return 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=720&q=82';
  if (/build|mason|construction|राजमिस्त्री|मजदूर|बेलदार|ईंट|प्लास्टर/.test(key)) return 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=720&q=82';
  if (/paint|पेंट/.test(key)) return 'https://images.unsplash.com/photo-1562259949-e8e7689d7828?auto=format&fit=crop&w=720&q=82';
  if (/carpent|बढ़ई|लकड़ी/.test(key)) return 'https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=720&q=82';
  if (/weld|वेल्ड/.test(key)) return 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=720&q=82';
  if (/care|बुजुर्ग|बच्चों|nurs/.test(key)) return 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=720&q=82';
  if (/security|guard|चौकीदार|गार्ड/.test(key)) return 'https://images.unsplash.com/photo-1557597774-9d273605dfa9?auto=format&fit=crop&w=720&q=82';
  if (/pack|warehouse|गोदाम|पैकिंग/.test(key)) return 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=720&q=82';
  return 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=720&q=82';
}

export function WorkerServices({ compact = true }: { compact?: boolean }) {
  const { data = [], isLoading, isError } = useQuery({
    queryKey: ['worker-skill-catalogue'],
    queryFn: async () => {
      const response = await api.get('/skills', { params: { kind: 'worker' } });
      return (response.data?.skills || []) as WorkerSkill[];
    },
    staleTime: 60_000,
  });
  const skills = data.filter((skill) => skill._id && skill.name);
  const visibleSkills = compact ? skills.slice(0, 8) : skills;

  return (
    <section aria-labelledby="worker-services-heading" className="bg-white py-8 sm:py-11">
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-orange-700"><Users className="h-4 w-4" /> Skilled workforce</p>
            <h2 id="worker-services-heading" className="mt-2 text-2xl font-extrabold tracking-tight text-[#0b1f4d] sm:text-3xl">Worker services</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">Explore skilled people for everyday, home, farm and project work.</p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Verified profiles</span>
              {!isLoading && !isError && <span>{skills.length} skills available</span>}
            </div>
          </div>
          {compact && <Link href="/worker-skills" className="inline-flex w-fit items-center gap-1 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-[#0b1f4d] transition hover:border-orange-300 hover:text-orange-700">View all skills <ArrowRight className="h-4 w-4" /></Link>}
        </div>
        {isError ? <p role="status" className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Worker skills are temporarily unavailable. Please try again shortly.</p> : isLoading ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-100" />)}</div>
        ) : visibleSkills.length ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {visibleSkills.map((skill) => (
              <article key={skill._id} className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-[0_5px_18px_rgba(11,31,77,.05)]">
                <div className="relative h-36 overflow-hidden sm:h-44">
                  <img src={photoFor(skill)} alt={skill.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#07172f]/90 via-[#07172f]/15 to-transparent" />
                  <div className="absolute inset-x-3 bottom-3">
                    <p className="line-clamp-2 text-sm font-bold text-white drop-shadow sm:text-base">{skill.name}</p>
                    <p className="mt-1 line-clamp-1 text-[11px] font-medium text-white/75">{skill.category || 'Skilled worker'}</p>
                    <p className="mt-2 inline-flex rounded-full bg-white/95 px-2.5 py-1 text-xs font-extrabold text-[#0b1f4d] shadow-sm">₹500 <span className="ml-1 font-semibold text-slate-600">/ day</span></p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : <p className="mt-6 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Worker skills will appear here when the active catalogue is available.</p>}
        {!compact && <p className="mt-5 text-xs text-slate-500">Displayed worker rate: ₹500 per day. Nearby worker discovery is available only inside the customer dashboard.</p>}
      </div>
    </section>
  );
}
