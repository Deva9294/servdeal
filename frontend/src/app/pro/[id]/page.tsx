import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MapPin, Phone, ShieldCheck, Star, BriefcaseBusiness, ArrowRight } from 'lucide-react';
import { API_URL, SITE_URL } from '@/lib/constants';

type PublicProvider = {
  _id: string; name: string; phone?: string; avatar?: string; shopName?: string; shopPhoto?: string;
  shopAddress?: { line1?: string; city?: string; state?: string; pincode?: string };
  experienceYears?: number; rating?: number; reviewCount?: number; completedJobs?: number; bio?: string;
  skills?: string[]; services?: Array<{ _id: string; name: string; slug: string; basePrice?: number }>;
  servicePricing?: Array<{ service: string | { _id: string }; serviceFee: number; labourCharge: number }>;
  travelRatePerKm?: number; verified?: boolean;
};

async function getProvider(id: string): Promise<PublicProvider | null> {
  try {
    const response = await fetch(`${API_URL.replace(/\/$/, '')}/providers/${encodeURIComponent(id)}/public`, { next: { revalidate: 300 } });
    if (!response.ok) return null;
    const payload = await response.json();
    return payload.data || null;
  } catch { return null; }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const provider = await getProvider(id);
  if (!provider) return { title: 'Provider profile not found' };
  const verificationLabel = provider.verified ? 'Verified ServDeal Professional' : 'ServDeal Professional';
  const title = `${provider.shopName || provider.name} | ${verificationLabel}`;
  const description = `View services, experience, ratings and contact details for ${provider.shopName || provider.name} on ServDeal.`;
  return {
    title, description,
    alternates: { canonical: `${SITE_URL}/pro/${provider._id}` },
    openGraph: { title, description, url: `${SITE_URL}/pro/${provider._id}`, type: 'profile' },
  };
}

export default async function PublicProviderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const provider = await getProvider(id);
  if (!provider) notFound();
  const address = [provider.shopAddress?.line1, provider.shopAddress?.city, provider.shopAddress?.state, provider.shopAddress?.pincode].filter(Boolean).join(', ');
  const pricing = provider.servicePricing || [];
  const priceFor = (serviceId: string) => pricing.find((item) => (typeof item.service === 'string' ? item.service : item.service?._id) === serviceId);

  return (
    <main className="min-h-screen bg-[var(--background)]">
      <section className="gradient-hero border-b border-slate-200/70 px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto flex max-w-5xl flex-col gap-6 sm:flex-row sm:items-center">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-3xl border-4 border-white bg-brand-navy text-3xl font-bold text-white shadow-xl">
            {provider.avatar || provider.shopPhoto ? <img src={provider.avatar || provider.shopPhoto} alt={provider.name} className="h-full w-full object-cover" /> : provider.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${provider.verified ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{provider.verified && <ShieldCheck className="h-3.5 w-3.5" />} {provider.verified ? 'ServDeal Verified' : 'ServDeal Professional'}</span><span className="inline-flex items-center gap-1 text-sm text-slate-600"><Star className="h-4 w-4 fill-amber-400 text-amber-400" /> {Number(provider.rating || 0).toFixed(1)} ({provider.reviewCount || 0} reviews)</span></div>
            <h1 className="mt-3 text-3xl font-extrabold text-brand-navy sm:text-4xl">{provider.shopName || provider.name}</h1>
            <p className="mt-1 text-sm text-slate-600">{provider.name} · {provider.experienceYears || 0} years experience</p>
            {address && <p className="mt-2 flex items-center gap-2 text-sm text-slate-500"><MapPin className="h-4 w-4" /> {address}</p>}
          </div>
          {provider.phone && <a href={`tel:${provider.phone}`} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-orange px-5 py-3 font-bold text-white shadow-lg"><Phone className="h-4 w-4" /> Call provider</a>}
        </div>
      </section>
      <section className="mx-auto grid max-w-5xl gap-6 px-4 py-9 sm:px-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-sm backdrop-blur"><h2 className="text-xl font-bold text-brand-navy">About this professional</h2><p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-600">{provider.bio || 'This verified professional offers services through the ServDeal marketplace.'}</p><div className="mt-4 flex flex-wrap gap-2">{(provider.skills || []).map((skill) => <span key={skill} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{skill}</span>)}</div></div>
          <div><h2 className="mb-3 text-xl font-bold text-brand-navy">Services offered</h2><div className="grid gap-3 sm:grid-cols-2">{(provider.services || []).map((service) => { const price = priceFor(service._id); return <article key={service._id} className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm"><h3 className="font-bold text-brand-navy">{service.name}</h3><p className="mt-2 text-sm text-slate-500">Provider service fee: ₹{price?.serviceFee ?? service.basePrice ?? 'Quote'}</p>{price && <p className="mt-1 text-xs text-slate-500">Labour charge: ₹{price.labourCharge}</p>}<Link href={`/services/${service.slug}`} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-orange">View service <ArrowRight className="h-4 w-4" /></Link></article>; })}</div>{!provider.services?.length && <p className="rounded-xl border border-dashed p-5 text-sm text-slate-500">No public service list is available yet.</p>}</div>
        </div>
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-sm"><h2 className="font-bold text-brand-navy">Professional details</h2><div className="mt-4 space-y-4 text-sm"><p className="flex items-center gap-2 text-slate-600"><BriefcaseBusiness className="h-4 w-4 text-brand-orange" /> {provider.completedJobs || 0} completed jobs</p><p className="text-slate-600">{provider.experienceYears || 0} years experience</p><p className="text-slate-600">Travel charge: ₹{provider.travelRatePerKm || 0}/km where applicable</p><p className="text-xs leading-5 text-slate-500">Final availability, travel charges and total price are confirmed after entering your service location and booking details.</p></div><Link href="/services" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-navy px-4 py-3 text-sm font-bold text-white">Book through ServDeal <ArrowRight className="h-4 w-4" /></Link></aside>
      </section>
    </main>
  );
}
