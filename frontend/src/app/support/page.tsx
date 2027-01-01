import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PageHero } from '@/components/content/PageHero';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { BRAND } from '@/lib/constants';
import { MessageCircle, Phone, FileText, HelpCircle, Mail } from 'lucide-react';

export const metadata: Metadata = { title: 'Customer Support', description: 'Find help with ServDeal service bookings, payments, provider visits and account questions.' };

const channels = [
  { icon: MessageCircle, title: 'Booking chat', desc: 'Open your account to view available booking conversations.', href: '/dashboard/chat' },
  { icon: Phone, title: 'Phone support', desc: BRAND.phone, href: `tel:${BRAND.phone.replace(/\s/g, '')}` },
  { icon: Mail, title: 'Email support', desc: BRAND.email, href: `mailto:${BRAND.email}` },
  { icon: HelpCircle, title: 'Help centre', desc: 'Guides for bookings, payments and account access.', href: '/help' },
  { icon: FileText, title: 'FAQs', desc: 'Answers to common customer and professional questions.', href: '/faqs' },
];

export default function SupportPage() {
  return (
    <PublicLayout>
      <PageHero title="How can we" highlight="help?" description="Find the right support route for a booking, payment, account or service question." />
      <section className="pb-20">
        <div className="mx-auto max-w-5xl px-4 lg:px-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {channels.map((c) => (
              <Link key={c.title} href={c.href} className="group">
                <Card className="flex h-full gap-4 rounded-2xl border border-slate-100 p-6 shadow-sm transition group-hover:-translate-y-1 group-hover:border-orange-200 group-hover:shadow-md">
                  <c.icon className="h-7 w-7 shrink-0 text-brand-orange" />
                  <div><h2 className="font-semibold text-brand-navy">{c.title}</h2><p className="mt-1 break-words text-sm leading-6 text-slate-600">{c.desc}</p></div>
                </Card>
              </Link>
            ))}
          </div>
          <Card className="mt-10 rounded-3xl bg-[#0b1f4d] p-8 text-center text-white">
            <h2 className="text-xl font-bold">Need help with an active booking?</h2>
            <p className="mt-2 text-sm text-white/70">Sign in to review the booking status, available chat and support options.</p>
            <Link href="/dashboard" className="mt-5 inline-block"><Button>Go to dashboard</Button></Link>
          </Card>
        </div>
      </section>
    </PublicLayout>
  );
}