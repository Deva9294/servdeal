import Link from 'next/link';
import { ArrowRight, BadgeCheck, BriefcaseBusiness, ClipboardList, Compass, MapPinned, WalletCards } from 'lucide-react';

const highlights = [
  { value: '85', label: 'listed services' },
  { value: '19', label: 'service categories' },
  { value: '20 km', label: 'provider discovery radius' },
];

const steps = [
  {
    icon: Compass,
    title: 'Find the right service',
    description: 'Browse the active catalogue and explore the work you need, from everyday repairs to home and farm support.',
  },
  {
    icon: WalletCards,
    title: 'Review the estimate',
    description: 'See the provider’s service price, labour charge and applicable travel charge before confirming your request.',
  },
  {
    icon: ClipboardList,
    title: 'Follow every booking',
    description: 'Keep booking updates, provider progress and service details together in your ServDeal account.',
  },
];

export function HomePlatformSection() {
  return (
    <section className="sd-page relative overflow-hidden py-14 sm:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute -right-28 top-10 h-80 w-80 rounded-full bg-orange-200/30 blur-3xl" />
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="overflow-hidden rounded-[30px] border border-white/70 bg-gradient-to-br from-[#0b1f4d] via-[#102d65] to-[#173d7a] p-6 text-white shadow-[0_24px_65px_rgba(11,31,77,.16)] sm:p-9 lg:p-11">
          <div className="grid gap-8 lg:grid-cols-[1.1fr_.9fr] lg:items-end">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.16em] text-orange-200">
                <BadgeCheck className="h-4 w-4" /> One platform. Many everyday needs.
              </p>
              <h2 className="mt-4 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
                Local services, organised around the way you need them.
              </h2>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-blue-100/80 sm:text-base">
                Discover available professionals, understand the estimate and keep your service booking journey in one place.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {highlights.map((item) => (
                <div key={item.label} className="rounded-2xl border border-white/15 bg-white/[.08] p-3 text-center backdrop-blur-xl sm:p-4">
                  <p className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">{item.value}</p>
                  <p className="mt-1 text-[10px] leading-4 text-blue-100/75 sm:text-xs">{item.label}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-8 grid gap-3 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, description }, index) => (
              <article key={title} className="rounded-2xl border border-white/15 bg-white/[.07] p-5 backdrop-blur-xl transition hover:-translate-y-1 hover:bg-white/[.11]">
                <div className="flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-orange-400/15 text-orange-200">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-bold tracking-[.18em] text-white/35">0{index + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-blue-100/75">{description}</p>
              </article>
            ))}
          </div>
          <div className="mt-7 flex flex-col gap-3 border-t border-white/15 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-orange-200"><BriefcaseBusiness className="h-5 w-5" /></span>
              <div>
                <p className="text-sm font-bold">Are you a service professional?</p>
                <p className="text-xs text-blue-100/70">Build your presence and receive relevant service requests.</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/services" className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-[#0b1f4d] transition hover:bg-orange-50">
                Explore services <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/become-provider" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/15">
                Join as provider <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
