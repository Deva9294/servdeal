import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PageHero } from '@/components/content/PageHero';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Wallet, Calendar, BadgeCheck, Smartphone, TrendingUp, Headphones } from 'lucide-react';
import { SITE_URL } from '@/lib/constants';

export const metadata: Metadata = {
  title: 'Become a Service Professional',
  description: 'Join ServDeal as an independent service professional. Create a profile, list your skills and manage booking requests.',
  alternates: { canonical: `${SITE_URL}/become-provider` },
  openGraph: {
    title: 'Become a Service Professional | ServDeal',
    description: 'Join ServDeal as an independent service professional. Create a profile, list your skills and manage booking requests.',
    url: `${SITE_URL}/become-provider`,
    type: 'website',
  },
};

const benefits = [
  { icon: TrendingUp, title: 'Local discovery', desc: 'Create a profile so customers can discover your services in locations where ServDeal is active.' },
  { icon: Wallet, title: 'Earnings visibility', desc: 'Review booking earnings, platform deductions and payout status in your provider account.' },
  { icon: Calendar, title: 'Manage availability', desc: 'Update your availability and manage incoming booking requests from your workspace.' },
  { icon: BadgeCheck, title: 'Profile verification', desc: 'Complete the required review steps. Verification status is shown after the platform review.' },
  { icon: Smartphone, title: 'Provider workspace', desc: 'Manage services, bookings, profile details and earnings from the provider experience.' },
  { icon: Headphones, title: 'Support resources', desc: 'Use the platform support channels for onboarding and booking-related questions.' },
];

const steps = [
  'Create your account with accurate contact details',
  'Complete the requested profile and identity information',
  'Add the services you offer and set your own prices',
  'Submit your profile for review and manage availability after approval',
];

export default function BecomeProviderPage() {
  return (
    <PublicLayout>
      <PageHero title="Build your local service" highlight="business" description="Bring your skills online. Create a professional profile, choose the services you offer and manage customer requests through ServDeal.">
        <Link href="/provider/onboarding" className="mt-8 inline-block"><Button size="lg">Start registration</Button></Link>
      </PageHero>
      <section className="py-16"><div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="mx-auto max-w-2xl text-center"><p className="text-sm font-bold uppercase tracking-[.18em] text-brand-orange">For professionals</p><h2 className="mt-3 text-2xl font-bold text-brand-navy">Tools to manage your work</h2><p className="mt-3 text-sm leading-7 text-slate-600">ServDeal provides a digital workspace for independent professionals. Customer demand, booking volume and earnings are not guaranteed.</p></div>
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">{benefits.map((benefit) => <Card key={benefit.title} className="rounded-2xl border border-slate-100 p-6 shadow-sm"><benefit.icon className="h-9 w-9 text-brand-orange" /><h3 className="mt-4 font-semibold text-brand-navy">{benefit.title}</h3><p className="mt-2 text-sm leading-7 text-slate-600">{benefit.desc}</p></Card>)}</div>
      </div></section>
      <section className="bg-brand-navy py-16 text-white"><div className="mx-auto max-w-3xl px-4 lg:px-6"><h2 className="text-center text-2xl font-bold">How onboarding works</h2><ol className="mt-9 space-y-4">{steps.map((step, i) => <li key={step} className="flex gap-4 rounded-xl bg-white/10 p-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-orange font-bold">{i + 1}</span><span className="pt-2 leading-6">{step}</span></li>)}</ol><div className="mt-9 text-center"><Link href="/login?role=provider"><Button variant="secondary" size="lg">Already registered? Sign in</Button></Link></div></div></section>
      <section className="py-12"><div className="mx-auto max-w-3xl px-4 text-center"><p className="text-sm leading-7 text-slate-500">ServDeal connects customers with independent service professionals. Registration does not guarantee approval, employment, a minimum number of bookings or a specific income.</p></div></section>
    </PublicLayout>
  );
}
