import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PageHero } from '@/components/content/PageHero';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { BRAND } from '@/lib/constants';
import { Phone, FileText, HelpCircle, CalendarCheck } from 'lucide-react';

export const metadata: Metadata = { title: 'Customer Support', description: 'Get help with ServDeal bookings, payments, provider visits and account questions.', alternates: { canonical: '/support' } };

const channels = [
  { icon: Phone, title: 'Phone support', desc: BRAND.phone, href: `tel:${BRAND.phone.replace(/\\s/g, '')}` },
  { icon: HelpCircle, title: 'Help center', desc: 'Guides for bookings, payments and account access.', href: '/help' },
  { icon: FileText, title: 'Frequently asked questions', desc: 'Find answers to common service and account questions.', href: '/faqs' },
];

export default function SupportPage() {
  return (
    <PublicLayout>
      <PageHero title="Customer" highlight="Support" description="Find guidance for bookings, payments, professional visits and your ServDeal account." />
      <section className="pb-20"><div className="mx-auto max-w-4xl px-4 lg:px-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{channels.map((channel) => <Link key={channel.title} href={channel.href}><Card className="h-full rounded-2xl border border-slate-100 p-6 transition hover:-translate-y-1 hover:border-orange-200 hover:shadow-md"><channel.icon className="h-8 w-8 text-brand-orange" /><h2 className="mt-4 font-semibold text-brand-navy">{channel.title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{channel.desc}</p><span className="mt-4 inline-block text-sm font-semibold text-brand-orange">Open <span aria-hidden="true">→</span></span></Card></Link>)}</div>
        <Card className="mt-8 rounded-2xl p-8 text-center"><CalendarCheck className="mx-auto h-9 w-9 text-brand-orange" /><h2 className="mt-4 text-lg font-bold text-brand-navy">Need help with an existing booking?</h2><p className="mt-2 text-sm leading-6 text-slate-600">Sign in and open the relevant booking to review its current status and available support options.</p><Link href="/dashboard/bookings" className="mt-5 inline-block"><Button>View my bookings</Button></Link></Card>
      </div></section>
    </PublicLayout>
  );
}