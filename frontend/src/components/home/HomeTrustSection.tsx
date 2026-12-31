import Link from 'next/link';
import { ArrowRight, BadgeCheck, ClipboardCheck, MapPinned, WalletCards } from 'lucide-react';

const benefits = [
  { icon: BadgeCheck, title: 'Reviewed provider profiles', description: 'Provider verification helps customers discover eligible professionals.' },
  { icon: WalletCards, title: 'Clearer estimates', description: 'Review service, labour and applicable travel charges before confirming.' },
  { icon: MapPinned, title: 'Local discovery', description: 'See eligible online providers within the platform service radius.' },
  { icon: ClipboardCheck, title: 'Booking updates', description: 'Keep booking details and progress together from request to completion.' },
];

export function HomeTrustSection() {
  return (
    <section className="sd-page py-16 sm:py-20">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 lg:grid-cols-[.9fr_1.1fr] lg:items-center lg:px-6">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[.2em] text-orange-700">The ServDeal standard</p>
          <h2 className="mt-3 max-w-lg text-3xl font-extrabold leading-tight tracking-tight text-brand-navy sm:text-4xl">A service experience built around clarity.</h2>
          <p className="mt-4 max-w-lg text-sm leading-7 text-slate-600 sm:text-base">Know what you are booking, understand the estimate and keep track of the request without jumping between places.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/services" className="inline-flex items-center gap-2 rounded-full bg-brand-navy px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-950/10 transition hover:-translate-y-0.5 hover:bg-[#17366f]">Find a service <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/how-it-works" className="inline-flex items-center rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-brand-navy transition hover:border-orange-400">How it works</Link>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {benefits.map(({ icon: Icon, title, description }, index) => (
            <article key={title} className="group rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_6px_24px_rgba(11,31,77,.045)] transition hover:-translate-y-1 hover:border-orange-200 hover:shadow-[0_14px_32px_rgba(11,31,77,.09)]">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-700 transition group-hover:bg-brand-orange group-hover:text-white"><Icon className="h-5 w-5" aria-hidden="true" /></div>
              <span className="mt-5 block text-[10px] font-extrabold tracking-[.18em] text-orange-600">0{index+1}</span>
              <h3 className="mt-1 font-extrabold text-brand-navy">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
