'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Award, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function ProviderCTA() {
  return (
    <section className="sd-page py-14 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <motion.div initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0b1f4d] via-[#102b60] to-[#183c76] p-6 text-white shadow-2xl shadow-blue-950/10 sm:p-10 lg:p-12">
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full border-[40px] border-white/[.06]" />
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-orange shadow-lg shadow-orange-950/25"><Award className="h-6 w-6 text-white" /></div>
              <p className="mt-5 text-[11px] font-bold uppercase tracking-[.18em] text-orange-200">Grow with ServDeal</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Turn your skills into new opportunities.</h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/70">Create a provider profile, submit your details for verification and manage your service availability from one place.</p>
              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-white/75"><span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-orange-300" /> Your services & pricing</span><span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-orange-300" /> Booking management</span></div>
            </div>
            <Link href="/become-provider" className="shrink-0"><Button className="rounded-full bg-brand-orange px-6 py-3 font-bold text-white shadow-lg shadow-orange-950/20 hover:bg-orange-600">Become a provider <ArrowUpRight className="ml-2 inline h-4 w-4" /></Button></Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
