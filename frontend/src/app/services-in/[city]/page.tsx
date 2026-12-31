import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MapPin, ArrowRight, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { SERVICES } from '@/data/services';
import { SITE_URL } from '@/lib/constants';

const CITIES = [
  { slug: 'rehti', name: 'Rehti', state: 'Madhya Pradesh' },
  { slug: 'sehore', name: 'Sehore', state: 'Madhya Pradesh' },
  { slug: 'bhopal', name: 'Bhopal', state: 'Madhya Pradesh' },
  { slug: 'indore', name: 'Indore', state: 'Madhya Pradesh' },
  { slug: 'itarsi', name: 'Itarsi', state: 'Madhya Pradesh' },
  { slug: 'hoshangabad', name: 'Narmadapuram', state: 'Madhya Pradesh' },
  { slug: 'dewas', name: 'Dewas', state: 'Madhya Pradesh' },
  { slug: 'ujjain', name: 'Ujjain', state: 'Madhya Pradesh' },
  { slug: 'jabalpur', name: 'Jabalpur', state: 'Madhya Pradesh' },
  { slug: 'gwalior', name: 'Gwalior', state: 'Madhya Pradesh' },
  { slug: 'mandsaur', name: 'Mandsaur', state: 'Madhya Pradesh' },
  { slug: 'sagar', name: 'Sagar', state: 'Madhya Pradesh' },
  { slug: 'delhi', name: 'Delhi', state: 'Delhi' },
  { slug: 'mumbai', name: 'Mumbai', state: 'Maharashtra' },
  { slug: 'pune', name: 'Pune', state: 'Maharashtra' },
  { slug: 'jaipur', name: 'Jaipur', state: 'Rajasthan' },
  { slug: 'lucknow', name: 'Lucknow', state: 'Uttar Pradesh' },
  { slug: 'kanpur', name: 'Kanpur', state: 'Uttar Pradesh' },
  { slug: 'agra', name: 'Agra', state: 'Uttar Pradesh' },
  { slug: 'ahmedabad', name: 'Ahmedabad', state: 'Gujarat' },
  { slug: 'surat', name: 'Surat', state: 'Gujarat' },
  { slug: 'nagpur', name: 'Nagpur', state: 'Maharashtra' },
  { slug: 'hyderabad', name: 'Hyderabad', state: 'Telangana' },
  { slug: 'bengaluru', name: 'Bengaluru', state: 'Karnataka' },
  { slug: 'chennai', name: 'Chennai', state: 'Tamil Nadu' },
  { slug: 'kolkata', name: 'Kolkata', state: 'West Bengal' },
];

const sehoreFaqs = [
  { question: 'How can I find a home service in Sehore?', answer: 'Choose a service on ServDeal, enter your service location and check the providers available for that location. Availability is confirmed from live service and provider information.' },
  { question: 'Which services can I explore on ServDeal in Sehore?', answer: 'Browse the service catalogue, which may include electrician, plumbing, appliance repair, cleaning and other categories. The services and providers shown for your location determine what can be booked.' },
  { question: 'Are prices fixed for every provider?', answer: 'Prices can vary by provider, work required, labour and travel. Review the provider quote and booking details before confirming.' },
  { question: 'How do I become a service provider with ServDeal?', answer: 'Use the Become a Provider option, create your profile, add the services and pricing you offer, and complete the platform verification process.' },
];

export function generateStaticParams() {
  return CITIES.map(({ slug }) => ({ city: slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ city: string }> }): Promise<Metadata> {
  const { city: slug } = await params;
  const city = CITIES.find((item) => item.slug === slug);
  if (!city) return { title: 'City not found' };
  const isSehore = slug === 'sehore';
  const title = isSehore ? 'Home Services in Sehore, Madhya Pradesh | ServDeal' : `Home Services in ${city.name}, ${city.state} | ServDeal`;
  const description = isSehore
    ? 'Explore home repair and maintenance services in Sehore, Madhya Pradesh. Browse ServDeal services, check provider availability for your location and review booking details before confirming.'
    : `Explore home maintenance and repair services in ${city.name}. Check service availability and booking details through ServDeal.`;
  return {
    title,
    description,
    keywords: isSehore
      ? ['home services in Sehore', 'electrician in Sehore', 'plumber in Sehore', 'AC repair Sehore', 'cleaning services Sehore', 'ServDeal Sehore']
      : [`home services in ${city.name}`, `local services ${city.name}`, 'ServDeal'],
    alternates: { canonical: `${SITE_URL}/services-in/${city.slug}` },
    openGraph: { title, description, url: `${SITE_URL}/services-in/${city.slug}`, type: 'website' },
  };
}

export default async function CityServicesPage({ params }: { params: Promise<{ city: string }> }) {
  const { city: slug } = await params;
  const city = CITIES.find((item) => item.slug === slug);
  if (!city) notFound();
  const isSehore = slug === 'sehore';
  const faqSchema = isSehore ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: sehoreFaqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  } : null;

  return (
    <main className="min-h-screen bg-[var(--background)]">
      {faqSchema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />}
      <section className="gradient-hero border-b border-slate-200/70 px-4 py-12 sm:px-6 sm:py-16">
        <div className="mx-auto max-w-6xl">
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-orange"><MapPin className="h-4 w-4" /> ServDeal local services</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold text-brand-navy sm:text-5xl">{isSehore ? 'Home Services in Sehore, Madhya Pradesh' : `Home Services in ${city.name}, ${city.state}`}</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
            {isSehore
              ? 'Looking for an electrician, plumber, appliance repair, cleaning or other home maintenance service in Sehore? Explore the ServDeal catalogue, enter your exact service location and check which professionals are currently available for your area.'
              : `Explore home maintenance and repair services in ${city.name}. Provider availability, serviceable areas and final prices are confirmed using your booking location and the provider’s live profile.`}
          </p>
          <div className="mt-6 flex items-center gap-2 text-sm text-slate-600"><ShieldCheck className="h-5 w-5 text-emerald-600" /> Provider verification and availability checks where applicable</div>
          <Link href="/services" className="mt-7 inline-flex items-center gap-2 rounded-xl bg-brand-orange px-5 py-3 text-sm font-bold text-white shadow-sm hover:opacity-90">Explore services <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>

      {isSehore && (
        <section className="mx-auto max-w-6xl px-4 py-9 sm:px-6">
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { title: 'Browse the catalogue', text: 'Explore available service categories and choose the work you need.' },
              { title: 'Check your location', text: 'Enter your service address to see whether a suitable provider is available.' },
              { title: 'Review before booking', text: 'Check provider details, quoted price and booking information before confirming.' },
            ].map((item) => <div key={item.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><CheckCircle2 className="h-5 w-5 text-emerald-600" /><h2 className="mt-3 font-bold text-brand-navy">{item.title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{item.text}</p></div>)}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-bold text-brand-navy">Browse home services in {city.name}</h2><p className="mt-1 text-sm text-slate-500">Catalogue and provider availability may vary by location.</p></div><Link href="/services" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-orange">All services <ArrowRight className="h-4 w-4" /></Link></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((service) => <Link key={service.slug} href={`/services/${service.slug}`} className="group rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:border-brand-orange/50 hover:shadow-lg"><div className="flex items-start justify-between gap-3"><div><h3 className="font-bold text-brand-navy group-hover:text-brand-orange">{service.name} in {city.name}</h3><p className="mt-1 text-sm text-slate-500">{service.description}</p></div><ArrowRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-brand-orange" /></div><p className="mt-4 text-sm font-semibold text-brand-orange">Indicative starting price ₹{service.basePrice}</p></Link>)}
        </div>
      </section>

      {isSehore && (
        <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <h2 className="text-2xl font-bold text-brand-navy">Frequently asked questions – Sehore</h2>
            <div className="mt-5 divide-y divide-slate-200">
              {sehoreFaqs.map((faq) => <div key={faq.question} className="py-4"><h3 className="font-semibold text-brand-navy">{faq.question}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{faq.answer}</p></div>)}
            </div>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <div className="rounded-2xl bg-brand-navy p-6 text-white sm:p-8">
          <h2 className="text-xl font-bold">Need a service in {city.name}?</h2>
          <p className="mt-2 max-w-2xl text-sm text-white/75">Choose a service and enter your exact location to check whether a suitable professional can serve your area.</p>
          <Link href="/services" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-orange px-5 py-3 text-sm font-bold text-white">Find a service <ArrowRight className="h-4 w-4" /></Link>
          <p className="mt-4 text-xs text-white/60">ServDeal – Fixing Problems, Delivering Trust.</p>
        </div>
      </section>
    </main>
  );
}
