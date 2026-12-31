import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MapPin, ArrowRight, ShieldCheck } from 'lucide-react';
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
  { slug: 'indore-urban', name: 'Indore Urban', state: 'Madhya Pradesh' },
  { slug: 'ahmedabad', name: 'Ahmedabad', state: 'Gujarat' },
  { slug: 'surat', name: 'Surat', state: 'Gujarat' },
  { slug: 'nagpur', name: 'Nagpur', state: 'Maharashtra' },
  { slug: 'hyderabad', name: 'Hyderabad', state: 'Telangana' },
  { slug: 'bengaluru', name: 'Bengaluru', state: 'Karnataka' },
  { slug: 'chennai', name: 'Chennai', state: 'Tamil Nadu' },
  { slug: 'kolkata', name: 'Kolkata', state: 'West Bengal' },
  { slug: 'patna', name: 'Patna', state: 'Bihar' },
];

export function generateStaticParams() {
  return CITIES.map(({ slug }) => ({ city: slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ city: string }> }): Promise<Metadata> {
  const { city: slug } = await params;
  const city = CITIES.find((item) => item.slug === slug);
  if (!city) return { title: 'City not found' };
  const title = `Home Services in ${city.name}, ${city.state} | ServDeal`;
  const description = `Explore electrician, plumbing, AC repair, cleaning and other home services in ${city.name}. Check service availability and book through ServDeal.`;
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/services-in/${city.slug}` },
    openGraph: { title, description, url: `${SITE_URL}/services-in/${city.slug}`, type: 'website' },
  };
}

export default async function CityServicesPage({ params }: { params: Promise<{ city: string }> }) {
  const { city: slug } = await params;
  const city = CITIES.find((item) => item.slug === slug);
  if (!city) notFound();

  return (
    <main className="min-h-screen bg-[var(--background)]">
      <section className="gradient-hero border-b border-slate-200/70 px-4 py-12 sm:px-6 sm:py-16">
        <div className="mx-auto max-w-6xl">
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-orange"><MapPin className="h-4 w-4" /> ServDeal city services</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold text-brand-navy sm:text-5xl">Home Services in {city.name}, {city.state}</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">Discover home maintenance and repair services in {city.name}. Provider availability, serviceable areas and final prices are confirmed using your booking location and the provider’s live profile.</p>
          <div className="mt-6 flex items-center gap-2 text-sm text-slate-600"><ShieldCheck className="h-5 w-5 text-emerald-600" /> Verified provider matching where available</div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-bold text-brand-navy">Browse services</h2><p className="mt-1 text-sm text-slate-500">Starting prices are indicative; provider quotes may vary.</p></div><Link href="/services" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-orange">All services <ArrowRight className="h-4 w-4" /></Link></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((service) => <Link key={service.slug} href={`/services/${service.slug}`} className="group rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:border-brand-orange/50 hover:shadow-lg"><div className="flex items-start justify-between gap-3"><div><h3 className="font-bold text-brand-navy group-hover:text-brand-orange">{service.name}</h3><p className="mt-1 text-sm text-slate-500">{service.description}</p></div><ArrowRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-brand-orange" /></div><p className="mt-4 text-sm font-semibold text-brand-orange">Starting at ₹{service.basePrice}</p></Link>)}
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6"><div className="rounded-2xl bg-brand-navy p-6 text-white sm:p-8"><h2 className="text-xl font-bold">Looking for a service in {city.name}?</h2><p className="mt-2 max-w-2xl text-sm text-white/75">Choose a service and enter your exact location to see whether a suitable professional can serve your area.</p><Link href="/services" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-orange px-5 py-3 text-sm font-bold text-white">Explore all services <ArrowRight className="h-4 w-4" /></Link></div></section>
    </main>
  );
}
