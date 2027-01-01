import type { Metadata } from "next";
import Link from "next/link";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageHero } from "@/components/content/PageHero";
import { Card } from "@/components/ui/Card";
import { ArrowRight, BadgeCheck, MapPin, ShieldCheck, Users } from "lucide-react";

export const metadata: Metadata = {
  title: "About ServDeal",
  description: "Learn how ServDeal helps customers discover local service professionals, understand service details and manage bookings.",
};

const values = [
  { icon: ShieldCheck, title: "Trust through clarity", text: "Clear provider information, visible booking details and support channels help customers make informed decisions." },
  { icon: MapPin, title: "Local by design", text: "Service discovery is built around your selected location and the professionals available in your area." },
  { icon: Users, title: "Opportunity for professionals", text: "ServDeal helps independent service professionals present their skills and connect with customers seeking local services." },
  { icon: BadgeCheck, title: "Accountability", text: "Booking updates, service records and customer feedback help make each interaction easier to follow." },
];

export default function AboutPage() {
  return (
    <PublicLayout>
      <PageHero title="Local services, made" highlight="simpler" description="ServDeal brings customers and independent service professionals together through one convenient digital platform." />
      <section className="py-14 md:py-20">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 lg:grid-cols-[1.05fr_.95fr] lg:px-6">
          <div>
            <p className="text-sm font-bold uppercase tracking-[.18em] text-brand-orange">Who we are</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-brand-navy md:text-4xl">Fixing Problems, Delivering Trust.</h2>
            <p className="mt-6 leading-8 text-slate-600">Finding the right person for a repair, maintenance task or everyday service should not feel complicated. ServDeal is being built to make local services easier to discover, compare and book.</p>
            <p className="mt-4 leading-8 text-slate-600">Customers can explore service categories, review available professional profiles, submit a booking and follow its progress. Service professionals can build a profile, list their skills and manage requests through their own workspace.</p>
            <p className="mt-4 leading-8 text-slate-600">ServDeal is expanding step by step. Availability depends on the service and the professionals active in the selected location; a listing does not guarantee that a slot is available.</p>
          </div>
          <div className="rounded-3xl bg-[#0b1f4d] p-8 text-white shadow-xl md:p-10">
            <p className="text-sm font-semibold uppercase tracking-[.18em] text-orange-200">Our purpose</p>
            <h3 className="mt-5 text-3xl font-bold leading-tight">Make every service interaction easier to understand and manage.</h3>
            <p className="mt-5 leading-7 text-white/75">From discovering a service to keeping track of a booking, we focus on useful information, simple digital tools and accessible support.</p>
            <Link href="/how-it-works" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#ff7a00] px-5 py-3 font-semibold text-white transition hover:bg-orange-600">See how it works <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>
      <section className="bg-slate-50 py-14 md:py-20">
        <div className="mx-auto max-w-7xl px-4 lg:px-6">
          <div className="max-w-2xl"><p className="text-sm font-bold uppercase tracking-[.18em] text-brand-orange">What guides us</p><h2 className="mt-3 text-3xl font-bold text-brand-navy">Built around useful principles</h2><p className="mt-3 text-slate-600">A dependable marketplace starts with clear expectations and respectful experiences for everyone.</p></div>
          <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {values.map((item) => <Card key={item.title} className="h-full rounded-2xl border border-slate-100 p-6 shadow-sm"><div className="grid h-12 w-12 place-items-center rounded-xl bg-orange-50 text-brand-orange"><item.icon className="h-6 w-6" /></div><h3 className="mt-5 font-bold text-brand-navy">{item.title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{item.text}</p></Card>)}
          </div>
        </div>
      </section>
      <section className="py-16"><div className="mx-auto max-w-4xl px-4 text-center"><h2 className="text-3xl font-bold text-brand-navy">Start with the service you need</h2><p className="mt-3 text-slate-600">Browse categories and check availability in your area.</p><div className="mt-7 flex flex-wrap justify-center gap-3"><Link href="/services" className="rounded-xl bg-brand-orange px-6 py-3 font-semibold text-white hover:bg-orange-600">Explore services</Link><Link href="/contact" className="rounded-xl border border-slate-200 px-6 py-3 font-semibold text-brand-navy hover:border-brand-orange">Contact ServDeal</Link></div></div></section>
    </PublicLayout>
  );
}