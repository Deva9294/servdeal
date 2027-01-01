import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PageHero } from '@/components/content/PageHero';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Handshake, ShieldCheck, Eye, MapPin, ArrowRight } from 'lucide-react';

export const metadata: Metadata = {
  title: 'About ServDeal',
  description: 'Learn about ServDeal, a service marketplace connecting customers with independent local professionals.',
  alternates: { canonical: '/about' },
  openGraph: { title: 'About ServDeal', description: 'Fixing Problems, Delivering Trust.' },
};

const values = [
  { icon: Handshake, title: 'Local connection', text: 'Help customers discover independent service professionals serving their area.' },
  { icon: Eye, title: 'Clear information', text: 'Make service details, provider profiles and booking charges easier to review before confirming.' },
  { icon: ShieldCheck, title: 'Trust through process', text: 'Use profile review, booking records and customer feedback to support more informed decisions.' },
  { icon: MapPin, title: 'Location-aware discovery', text: 'Show availability based on service areas and the professionals active nearby.' },
];

export default function AboutPage() {
  return (
    <PublicLayout>
      <PageHero title="Fixing Problems," highlight="Delivering Trust" description="ServDeal is building a simpler way for customers to find local service professionals and for independent professionals to manage their work." />
      <section className="py-14 md:py-20"><div className="mx-auto grid max-w-7xl gap-10 px-4 lg:grid-cols-[1.1fr_.9fr] lg:px-6">
        <div><p className="text-sm font-bold uppercase tracking-[.18em] text-brand-orange">Who we are</p><h2 className="mt-3 text-3xl font-bold tracking-tight text-brand-navy">A more connected local service experience</h2><div className="mt-6 space-y-4 text-base leading-8 text-slate-600"><p>Finding the right person for a repair or home service can take time. Customers need useful information before booking, while skilled local professionals need a practical way to present their services and respond to requests.</p><p>ServDeal is being built to bring these needs together through service discovery, professional profiles, location-aware matching and booking tools.</p><p>We are growing step by step, starting with local service availability and improving the experience as more professionals and customers join the platform.</p></div></div>
        <div className="rounded-3xl bg-gradient-to-br from-[#0b1f4d] to-blue-950 p-8 text-white md:p-10"><p className="text-sm font-semibold uppercase tracking-[.16em] text-orange-300">Our mission</p><h3 className="mt-5 text-3xl font-bold leading-tight">Make local services easier to discover, understand and book.</h3><p className="mt-5 leading-7 text-white/75">A platform built around clear information, responsible service expectations and better connections between customers and independent professionals.</p><div className="mt-8 h-1.5 w-20 rounded-full bg-brand-orange" /></div>
      </div></section>
      <section className="bg-slate-50 py-14 md:py-20"><div className="mx-auto max-w-7xl px-4 lg:px-6"><div className="max-w-2xl"><p className="text-sm font-bold uppercase tracking-[.18em] text-brand-orange">What matters</p><h2 className="mt-3 text-3xl font-bold text-brand-navy">Principles behind the platform</h2><p className="mt-3 leading-7 text-slate-600">Our product decisions are guided by the experience customers and service professionals need at each step.</p></div><div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{values.map((value) => <Card key={value.title} className="rounded-2xl border border-slate-100 p-6 shadow-sm"><value.icon className="h-9 w-9 text-brand-orange" /><h3 className="mt-4 font-bold text-brand-navy">{value.title}</h3><p className="mt-2 text-sm leading-7 text-slate-600">{value.text}</p></Card>)}</div></div></section>
      <section className="py-14"><div className="mx-auto max-w-5xl px-4 text-center lg:px-6"><h2 className="text-2xl font-bold text-brand-navy md:text-3xl">Be part of the ServDeal community</h2><p className="mx-auto mt-3 max-w-2xl leading-7 text-slate-600">Explore services as a customer or create a professional profile to offer services in your area.</p><div className="mt-7 flex flex-wrap justify-center gap-3"><Link href="/services"><Button size="lg">Explore services <ArrowRight className="ml-2 h-4 w-4" /></Button></Link><Link href="/become-provider"><Button size="lg" variant="secondary">Join as a professional</Button></Link></div></div></section>
    </PublicLayout>
  );
}