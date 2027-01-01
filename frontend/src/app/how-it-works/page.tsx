import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PageHero } from '@/components/content/PageHero';
import { HowItWorks } from '@/components/home/HowItWorks';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Search, ClipboardList, CreditCard, MapPin, MessageSquare } from 'lucide-react';

export const revalidate = 86400;
export const metadata: Metadata = {
  title: 'How It Works | Book Local Services',
  description: 'See how to discover local service professionals, review provider pricing and manage a ServDeal booking.',
  alternates: { canonical: '/how-it-works' },
};

const steps = [
  { icon: Search, title: 'Choose a service', text: 'Browse the service catalogue and select the work you need help with.' },
  { icon: MapPin, title: 'Check local availability', text: 'Enter your service address to find eligible professionals serving your area.' },
  { icon: ClipboardList, title: 'Review the professional and quote', text: 'Compare available profile details and review service, labour, travel and applicable charges before confirming.' },
  { icon: CreditCard, title: 'Confirm your booking', text: 'Follow the checkout options shown for your booking and keep the booking reference for updates.' },
  { icon: MessageSquare, title: 'Track and complete', text: 'Follow booking status in your account and use the booking support options if you need help.' },
];

export default function HowItWorksPage() {
  return (
    <PublicLayout>
      <PageHero title="A clearer way to" highlight="book local services" description="From choosing a service to following your booking, ServDeal brings the important details together in one place." />
      <section className="py-14"><div className="mx-auto max-w-6xl px-4 lg:px-6"><div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{steps.map((step, index) => <Card key={step.title} className="rounded-2xl border border-slate-100 p-6 shadow-sm"><div className="flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-50 text-brand-orange"><step.icon className="h-5 w-5" /></span><span className="text-sm font-bold text-slate-300">0{index + 1}</span></div><h2 className="mt-5 font-bold text-brand-navy">{step.title}</h2><p className="mt-2 text-sm leading-7 text-slate-600">{step.text}</p></Card>)}</div></div></section>
      <section className="bg-slate-50 py-14"><div className="mx-auto max-w-6xl px-4 lg:px-6"><h2 className="mb-7 text-center text-2xl font-bold text-brand-navy">The booking journey</h2><HowItWorks /></div></section>
      <section className="py-14"><div className="mx-auto max-w-4xl px-4 text-center"><h2 className="text-2xl font-bold text-brand-navy">Ready to find a professional?</h2><p className="mt-3 text-sm leading-7 text-slate-600">Availability, pricing and visit times depend on the service and professionals serving your address. Review the details shown in the booking flow before confirming.</p><div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/services"><Button size="lg">Browse services</Button></Link><Link href="/faqs"><Button variant="secondary" size="lg">Read FAQs</Button></Link></div></div></section>
    </PublicLayout>
  );
}