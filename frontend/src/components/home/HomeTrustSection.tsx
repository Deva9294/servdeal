import Link from 'next/link';
import { ArrowRight, BadgeCheck, ClipboardCheck, MapPinned, WalletCards } from 'lucide-react';

const benefits = [
  {
    icon: BadgeCheck,
    title: 'Verified professionals',
    description: 'Provider profiles are reviewed before they can switch Online and appear in customer discovery.',
  },
  {
    icon: WalletCards,
    title: 'Clear service estimates',
    description: 'Review provider service, labour and distance-based travel charges before confirming a booking.',
  },
  {
    icon: MapPinned,
    title: 'Nearby discovery',
    description: 'Find eligible Online providers within their service radius, up to the platform limit of 20 km.',
  },
  {
    icon: ClipboardCheck,
    title: 'Booking visibility',
    description: 'Keep your booking details and progress together, from request through service completion.',
  },
];

export function HomeTrustSection() {
  return (
    <section className="sd-page py-14 sm:py-20">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 lg:grid-cols-[.85fr_1.15fr] lg:items-center lg:px-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-orange-700">The ServDeal difference</p>
          <h2 className="mt-3 max-w-lg text-3xl font-bold leading-tight tracking-tight text-brand-navy sm:text-4xl">
            Book local help with more clarity and confidence.
          </h2>
          <p className="mt-4 max-w-lg text-sm leading-7 text-slate-600 sm:text-base">
            Choose an active service, compare available professionals and understand the estimate before you place a request.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/services" className="inline-flex items-center gap-2 rounded-full bg-brand-navy px-5 py-3 text-sm font-bold text-white transition hover:bg-[#17366f]">
              Find a service <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/how-it-works" className="inline-flex items-center rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-brand-navy transition hover:border-orange-400">
              How it works
            </Link>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {benefits.map(({ icon: Icon, title, description }, index) => (
            <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_28px_rgba(11,31,77,.055)]">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 text-orange-700">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-bold text-brand-navy">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
