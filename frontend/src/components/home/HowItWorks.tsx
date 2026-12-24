'use client';

import { motion } from 'framer-motion';
import { MapPin, ClipboardList, UserCheck, ShieldCheck, ArrowRight } from 'lucide-react';

const steps = [
  { icon: MapPin, title: 'Set your location', desc: 'Tell us where the service is needed.' },
  { icon: ClipboardList, title: 'Choose your service', desc: 'Explore the active service catalogue.' },
  { icon: UserCheck, title: 'Review & book', desc: 'Check the estimate and place a request.' },
  { icon: ShieldCheck, title: 'Track the journey', desc: 'Follow booking updates through completion.' },
];

export function HowItWorks() {
  return (
    <section className="relative overflow-hidden bg-white py-16 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-extrabold uppercase tracking-[.2em] text-orange-700">Simple by design</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl">A better way to get things done.</h2>
          <p className="mt-3 text-sm leading-6 text-slate-500 sm:text-base">From finding the right service to seeing the progress of your booking.</p>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => (
            <motion.article key={step.title} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * .08 }} className="group relative rounded-3xl border border-slate-200 bg-slate-50/70 p-6 transition hover:-translate-y-1 hover:border-orange-200 hover:bg-white hover:shadow-xl hover:shadow-slate-900/5">
              <div className="flex items-center justify-between"><span className="text-xs font-extrabold tracking-widest text-orange-600">0{i+1}</span><ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-1 group-hover:text-brand-orange" /></div>
              <div className="mt-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand-orange shadow-sm ring-1 ring-slate-200"><step.icon className="h-6 w-6" /></div>
              <h3 className="mt-5 font-extrabold text-brand-navy">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">{step.desc}</p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
