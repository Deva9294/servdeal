'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { ArrowRight, ShieldCheck, Users } from 'lucide-react';

type WorkerSkill = { _id: string; name: string; category?: string; icon?: string; image?: string };

const workerPhotoPools: Record<string, string[]> = {
  farm: ['photo-1500382017468-9049fed747ef','photo-1500937386664-56d1dfef3854','photo-1499529112087-3cb3b73a0e1a'],
  electrical: ['photo-1621905251189-236bf8be1a1a','photo-1621905251918-48416bd8575a','photo-1581092921461-eab62e97a780'],
  plumbing: ['photo-1607472586893-edb57bdc0e39','photo-1600566753086-00f18fb6b3ea','photo-1620626011761-996317b8d101'],
  cleaning: ['photo-1581578731548-c64695cc6952','photo-1527515637462-cff94eecc1ac','photo-1563453392212-326f5e854473'],
  cooking: ['photo-1556911220-e15b29be8c8f','photo-1556912172-45b7abe8b7e1','photo-1498837167922-ddd27525d352'],
  driving: ['photo-1449965408869-eaa3f722e40d','photo-1503376780353-7e6692767b70','photo-1492144534655-ae79c964c9d7'],
  construction: ['photo-1504307651254-35680f356dfd','photo-1503387762-592deb58ef4e','photo-1504917595217-d4dc5ebe6122'],
  paint: ['photo-1562259949-e8e7689d7828','photo-1589939705384-5185137a7f0f'],
  carpentry: ['photo-1620626011761-996317b8d101','photo-1600566753086-00f18fb6b3ea','photo-1600607687939-ce8a6c25118c'],
  welding: ['photo-1504917595217-d4dc5ebe6122','photo-1504307651254-35680f356dfd'],
  care: ['photo-1576091160399-112ba8d25d1d','photo-1584515933487-779824d29309'],
  security: ['photo-1557597774-9d273605dfa9','photo-1582139329536-e7284fece509'],
  warehouse: ['photo-1586528116311-ad8dd3c8310d','photo-1587293852726-70cdb56c2866'],
  other: ['photo-1521737711867-e3b97375f902','photo-1521791136064-7986c2920216','photo-1521737604893-d14cc237f11d'],
};
function photoPool(skill: WorkerSkill) {
  const key = (skill.name + ' ' + (skill.category || '')).toLowerCase();
  if (/farm|agri|crop|harvest|tractor|kheti|garden|mali|खेती|कृषि|फसल/.test(key)) return workerPhotoPools.farm;
  if (/electric|wiring|इलेक्ट्रीशियन|बिजली/.test(key)) return workerPhotoPools.electrical;
  if (/plumb|pipe|प्लंबर|नल/.test(key)) return workerPhotoPools.plumbing;
  if (/clean|सफाई|housekeep|कचरा/.test(key)) return workerPhotoPools.cleaning;
  if (/cook|cater|भोजन|रसोइया|वेटर/.test(key)) return workerPhotoPools.cooking;
  if (/driver|transport|लोडिंग|ड्राइवर|डिलीवरी|moving/.test(key)) return workerPhotoPools.driving;
  if (/build|mason|construction|राजमिस्त्री|मजदूर|बेलदार|ईंट|प्लास्टर/.test(key)) return workerPhotoPools.construction;
  if (/paint|पेंट/.test(key)) return workerPhotoPools.paint;
  if (/carpent|बढ़ई|लकड़ी/.test(key)) return workerPhotoPools.carpentry;
  if (/weld|वेल्ड/.test(key)) return workerPhotoPools.welding;
  if (/care|बुजुर्ग|बच्चों|nurs/.test(key)) return workerPhotoPools.care;
  if (/security|guard|चौकीदार|गार्ड/.test(key)) return workerPhotoPools.security;
  if (/pack|warehouse|गोदाम|पैकिंग/.test(key)) return workerPhotoPools.warehouse;
  return workerPhotoPools.other;
}
function photoFor(skill: WorkerSkill, used: Set<string>) {
  if (skill.image && !used.has(skill.image)) { used.add(skill.image); return skill.image; }
  const pool = photoPool(skill);
  let hash = 0;
  for (const char of skill.name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const start = hash % pool.length;
  const selected = pool.map((_, offset) => pool[(start + offset) % pool.length]).find((id) => !used.has(id));
  const chosen = selected || workerPhotoPools.other.find((id) => !used.has(id)) || workerPhotoPools.other[start % workerPhotoPools.other.length];
  used.add(chosen);
  return 'https://images.unsplash.com/' + chosen + '?auto=format&fit=crop&w=900&q=82';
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
  const usedSkillImages = new Set<string>();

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
                  <img src={photoFor(skill, usedSkillImages)} alt={skill.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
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
