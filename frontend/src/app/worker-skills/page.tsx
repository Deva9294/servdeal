import type { Metadata } from 'next';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { WorkerServices } from '@/components/home/WorkerServices';

export const metadata: Metadata = {
  title: 'Worker Skills Catalogue',
  description: 'Explore all skilled worker categories available through ServDeal.',
  alternates: { canonical: '/worker-skills' },
};

export default function WorkerSkillsPage() {
  return (
    <PublicLayout>
      <div className="bg-[#f7f8fb] px-4 pb-7 pt-10 sm:pt-14">
        <div className="mx-auto max-w-7xl">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-orange-700">ServDeal workforce</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0b1f4d] sm:text-4xl">Explore all worker skills</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Browse the full catalogue of skilled work. Nearby worker discovery is available after customer login.</p>
        </div>
      </div>
      <WorkerServices compact={false} />
    </PublicLayout>
  );
}
