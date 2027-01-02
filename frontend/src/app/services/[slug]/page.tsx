import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { API_URL, BRAND } from '@/lib/constants';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Star, CheckCircle2, HelpCircle, ClipboardCheck } from 'lucide-react';

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = true;
export const revalidate = 60;

async function getService(slug: string) {
  try {
    const response = await fetch(`${API_URL.replace(/\/$/, '')}/services/${encodeURIComponent(slug)}`, { next: { revalidate: 60 } });
    if (!response.ok) return null;
    const payload = await response.json();
    return payload.data ? { ...payload.data, reviews: payload.reviews || [] } : null;
  } catch {
    return null;
  }
}

type ServiceCardData = { name: string; slug: string; icon?: string; color?: string };

async function getActiveServices(): Promise<ServiceCardData[]> {
  try {
    const response = await fetch(`${API_URL.replace(/\/$/, '')}/services`, { next: { revalidate: 60 } });
    if (!response.ok) return [];
    const payload = await response.json();
    return payload.data || [];
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const service = await getService(slug);
  if (!service) return { title: 'Service Not Found' };
  return {
    title: service.name,
    alternates: { canonical: `/services/${slug}` },
    description: `Explore ${service.name} on ServDeal. Check active local professional availability, service scope and provider-specific pricing before booking.`,
  };
}

const faqs = [
  { q: 'How soon can a professional arrive?', a: 'Availability depends on your service location and the professionals currently active nearby. The available schedule is shown during booking.' },
  { q: 'How is the final price calculated?', a: 'Review the selected professional’s service price, labour charge, travel charge, applicable taxes and any approved material or additional-work estimate before confirming.' },
  { q: 'Are materials included?', a: 'Materials and spare parts are not assumed to be included. Confirm the scope and any additional material estimate with the professional before work begins.' },
  { q: 'What if I have a concern after the service?', a: 'Open the booking in your account and contact support with the booking reference. Any applicable revisit or warranty coverage will depend on the terms shown for that service.' },
];

export default async function ServiceDetailPage({ params }: Props) {
  const { slug } = await params;
  const service = await getService(slug);
  if (!service) notFound();
  const related = (await getActiveServices()).filter((item) => item.slug !== slug).slice(0, 4);

  return (
    <PublicLayout>
      <section className="bg-brand-navy py-12 text-white lg:py-16">
        <div className="mx-auto max-w-7xl px-4 lg:px-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-5">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-white/10 md:h-32 md:w-40">{service.image ? <img src={service.image} alt={service.name} className="h-full w-full object-cover" /> : <ServiceIcon name={service.icon} className={`${service.color || 'bg-white/10 text-white'} !h-full !w-full`} iconClassName="!h-10 !w-10" />}</div>
              <div><Badge status="active" className="mb-2 bg-white/15 text-white">Service category</Badge><h1 className="text-3xl font-bold md:text-4xl">{service.name}</h1><p className="mt-2 max-w-xl leading-7 text-white/80">{service.description}</p><p className="mt-3 text-sm text-white/70">Choose a professional to see their current price and availability.</p></div>
            </div>
            <Link href={`/dashboard/book?service=${service.slug}`}><Button size="lg" className="w-full md:w-auto">Check providers &amp; pricing</Button></Link>
          </div>
        </div>
      </section>

      <section className="py-14 md:py-16"><div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="max-w-2xl"><p className="text-sm font-bold uppercase tracking-[.18em] text-brand-orange">Before you confirm</p><h2 className="mt-2 text-2xl font-bold text-brand-navy">Know what is included</h2><p className="mt-3 text-sm leading-7 text-slate-600">ServDeal shows provider-specific prices so customers can review the actual offer before placing a request. The service scope may differ by professional and job requirements.</p></div>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            { title: 'Review the quote', text: 'Check the professional’s service price, labour and travel charges, taxes and total before payment.' },
            { title: 'Confirm the scope', text: 'Discuss the task, visit requirements, parts and any additional work before approving changes.' },
            { title: 'Keep the booking record', text: 'Use your booking page for status updates, messages, payment details and support requests.' },
          ].map((item) => <Card key={item.title} className="rounded-2xl border border-slate-100 p-6 shadow-sm"><div className="grid h-11 w-11 place-items-center rounded-xl bg-orange-50 text-brand-orange"><CheckCircle2 className="h-5 w-5" /></div><h3 className="mt-4 font-bold text-brand-navy">{item.title}</h3><p className="mt-2 text-sm leading-7 text-slate-600">{item.text}</p></Card>)}
        </div>
      </div></section>

      <section className="bg-slate-50 py-14"><div className="mx-auto max-w-3xl px-4 lg:px-6"><h2 className="flex items-center gap-2 text-2xl font-bold text-brand-navy"><HelpCircle className="h-7 w-7 text-brand-orange" /> Frequently asked questions</h2><div className="mt-7 space-y-3">{faqs.map((faq) => <details key={faq.q} className="group rounded-xl border border-slate-100 bg-white shadow-sm"><summary className="cursor-pointer list-none p-5 font-semibold text-brand-navy marker:content-none [&::-webkit-details-marker]:hidden">{faq.q}</summary><p className="border-t border-slate-100 px-5 pb-5 pt-3 text-sm leading-7 text-slate-600">{faq.a}</p></details>)}</div></div></section>

      <section className="py-14"><div className="mx-auto max-w-7xl px-4 lg:px-6"><h2 className="text-2xl font-bold text-brand-navy">Customer reviews</h2><div className="mt-7 grid gap-5 md:grid-cols-3">
        {(service.reviews || []).slice(0, 6).map((review: { _id: string; rating: number; comment?: string; customer?: { name?: string } }) => <Card key={review._id} className="rounded-2xl p-6"><div className="flex gap-1">{Array.from({ length: Math.max(0, Math.min(5, review.rating || 0)) }).map((_, i) => <Star key={i} className="h-4 w-4 fill-brand-orange text-brand-orange" />)}</div><p className="mt-3 text-sm leading-6 text-slate-600">“{review.comment || 'Customer review'}”</p><p className="mt-4 text-sm font-semibold text-brand-navy">{review.customer?.name || 'ServDeal customer'}</p></Card>)}
        {!service.reviews?.length && <p className="text-sm text-slate-500">No customer reviews are available for this service yet.</p>}
      </div></div></section>

      {related.length > 0 && <section className="border-t border-slate-100 py-14"><div className="mx-auto max-w-7xl px-4 lg:px-6"><h2 className="text-2xl font-bold text-brand-navy">Explore other services</h2><div className="mt-7 grid grid-cols-2 gap-4 md:grid-cols-4">{related.map((item) => <Link key={item.slug} href={`/services/${item.slug}`} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition hover:border-orange-200"><ServiceIcon name={item.icon || 'Wrench'} className={item.color || 'bg-orange-100 text-orange-700'} /><p className="mt-3 font-semibold text-brand-navy">{item.name}</p><span className="mt-2 inline-block text-sm text-brand-orange">View service</span></Link>)}</div></div></section>}

      <section className="bg-brand-orange py-12"><div className="mx-auto max-w-7xl px-4 text-center lg:px-6"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/15"><ClipboardCheck className="h-6 w-6 text-white" /></div><h2 className="mt-4 text-2xl font-bold text-white">Ready to find a {service.name} professional?</h2><p className="mt-2 text-white/90">Check who is available in your area and compare their booking details.</p><Link href={`/dashboard/book?service=${service.slug}`} className="mt-6 inline-block"><Button variant="navy" size="lg">Check availability</Button></Link></div></section>
    </PublicLayout>
  );
}