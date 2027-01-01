import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PageHero } from '@/components/content/PageHero';
import { Card } from '@/components/ui/Card';
import { BookOpen, CreditCard, User, Wrench } from 'lucide-react';

export const metadata: Metadata = { title: 'Help Center', description: 'Find ServDeal guidance for booking services, payments, account access and professional registration.', alternates: { canonical: '/help' } };

const guides = [
  { icon: BookOpen, title: 'Booking a service', links: [{ label: 'How ServDeal works', href: '/how-it-works' }, { label: 'Browse available services', href: '/services' }, { label: 'Review cancellation and refund information', href: '/refund' }] },
  { icon: CreditCard, title: 'Payments and refunds', links: [{ label: 'Payment and booking FAQs', href: '/faqs' }, { label: 'Refund information', href: '/refund' }, { label: 'Open your wallet', href: '/dashboard/wallet' }] },
  { icon: User, title: 'Your account', links: [{ label: 'Create an account', href: '/signup' }, { label: 'Sign in', href: '/login' }, { label: 'Reset password', href: '/forgot-password' }] },
  { icon: Wrench, title: 'For professionals', links: [{ label: 'Become a professional', href: '/become-provider' }, { label: 'Provider sign in', href: '/login?role=provider' }, { label: 'Safety guidelines', href: '/safety' }] },
];

export default function HelpPage() {
  return (
    <PublicLayout>
      <PageHero title="Help" highlight="Center" description="Find the right guide for your booking, account or professional workspace." />
      <section className="pb-20"><div className="mx-auto max-w-7xl px-4 lg:px-6">
        <p className="mb-8 max-w-3xl text-sm leading-7 text-slate-600">Browse the guides below for practical information. For an existing booking, sign in and open its details to see the current status and available actions.</p>
        <div className="grid gap-6 md:grid-cols-2">{guides.map((group) => <Card key={group.title} className="rounded-2xl border border-slate-100 p-6 shadow-sm"><group.icon className="h-8 w-8 text-brand-orange" /><h2 className="mt-4 font-semibold text-brand-navy">{group.title}</h2><ul className="mt-4 space-y-3">{group.links.map((link) => <li key={link.href}><Link href={link.href} className="text-sm font-medium text-brand-orange hover:underline">{link.label}</Link></li>)}</ul></Card>)}</div>
        <p className="mt-10 text-center text-sm text-slate-600">Still need help? <Link href="/support" className="font-semibold text-brand-orange hover:underline">Contact support</Link>.</p>
      </div></section>
    </PublicLayout>
  );
}