'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PageHero } from '@/components/content/PageHero';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

const FAQ_ITEMS = [
  { q: 'Where is ServDeal currently available?', a: 'ServDeal is building its service network around Rehti, Sehore, Madhya Pradesh and nearby locations. Enter your service address to see which categories and professionals are currently available there.' },
  { q: 'How do I book a service?', a: 'Choose a service, enter your location and booking details, review the available professional and price information, then confirm the booking using the options shown on screen.' },
  { q: 'Are all professionals verified?', a: 'Profiles and booking eligibility depend on the verification status recorded on the platform. Look for the verified status on an individual profile; do not assume every person or listing has completed every check.' },
  { q: 'How much will my service cost?', a: 'The amount can include the professional’s service price, labour or travel charges and any applicable taxes. Review the final breakdown shown before confirming payment.' },
  { q: 'Which payment methods can I use?', a: 'Available payment methods are shown at checkout and may vary by booking. Complete payment only through the official ServDeal checkout flow.' },
  { q: 'Can I cancel or request a refund?', a: 'Cancellation eligibility and any applicable charges depend on the booking status and the policy shown for that booking. For a payment or service dispute, open a support request from your account or contact ServDeal.' },
  { q: 'Does every service include a warranty?', a: 'No universal warranty should be assumed. If a service or package includes a warranty, its coverage and duration should be shown in the relevant booking or warranty details.' },
  { q: 'How do I join as a service professional?', a: 'Start from the provider registration page, complete the requested profile and document steps, and wait for the platform review. Approval is subject to verification.' },
  { q: 'Can I track an active booking?', a: 'Open your booking details to see the latest available status and tracking information. Live location or route details appear only when supported for that booking.' },
  { q: 'How can I contact support?', a: 'Visit the Support page or Contact page. Include your booking reference and a short description so the team can understand the issue.' },
];

export default function FaqsPage() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <PublicLayout>
      <PageHero title="Answers to your" highlight="questions" description="Clear information about booking, pricing, professional profiles, payments and support." />
      <section className="pb-20">
        <div className="mx-auto max-w-4xl px-4 lg:px-6">
          <div className="mb-7 flex items-center gap-3 rounded-2xl border border-orange-100 bg-orange-50/70 p-5"><HelpCircle className="h-6 w-6 shrink-0 text-brand-orange" /><p className="text-sm leading-6 text-slate-700">Booking-specific details shown in your account take precedence over general examples on this page.</p></div>
          <div className="space-y-3">
            {FAQ_ITEMS.map((item, i) => (
              <div key={item.q} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 p-5 text-left font-semibold text-brand-navy md:p-6">
                  <span>{item.q}</span><ChevronDown className={cn('h-5 w-5 shrink-0 text-brand-orange transition-transform', open === i && 'rotate-180')} />
                </button>
                {open === i && <p className="border-t border-slate-100 px-5 pb-6 pt-4 text-sm leading-7 text-slate-600 md:px-6">{item.a}</p>}
              </div>
            ))}
          </div>
          <div className="mt-10 rounded-3xl bg-[#0b1f4d] p-7 text-center text-white"><h2 className="text-xl font-bold">Still need help?</h2><p className="mt-2 text-sm text-white/70">Our support and contact pages explain how to reach the team.</p><div className="mt-5 flex flex-wrap justify-center gap-3"><Link href="/support" className="rounded-xl bg-brand-orange px-5 py-3 text-sm font-semibold text-white">Visit support</Link><Link href="/contact" className="rounded-xl border border-white/25 px-5 py-3 text-sm font-semibold text-white">Contact us</Link></div></div>
        </div>
      </section>
    </PublicLayout>
  );
}