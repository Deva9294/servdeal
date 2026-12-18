'use client';

import Link from 'next/link';
import { Mail, MapPin, Phone } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { BRAND } from '@/lib/constants';

const companyLinks = [
  { href: '/about', label: 'About ServDeal' },
  { href: '/how-it-works', label: 'How it works' },
  { href: '/blog', label: 'Guides and updates' },
  { href: '/careers', label: 'Careers' },
  { href: '/contact', label: 'Contact' },
];
const customerLinks = [
  { href: '/services', label: 'Explore services' },
  { href: '/dashboard/bookings', label: 'My bookings' },
  { href: '/dashboard/addresses', label: 'Saved addresses' },
  { href: '/help', label: 'Help centre' },
  { href: '/faqs', label: 'FAQs' },
];
const professionalLinks = [
  { href: '/provider/register', label: 'Join as a professional' },
  { href: '/provider', label: 'Professional sign in' },
  { href: '/training', label: 'Learning centre' },
];

function FooterLinks({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return <div><h2 className="text-sm font-bold text-white">{title}</h2><ul className="mt-4 space-y-3">{links.map((link)=><li key={link.href}><Link href={link.href} className="text-sm text-white/65 transition hover:text-orange-200">{link.label}</Link></li>)}</ul></div>;
}

export function Footer() {
  return (
    <footer className="bg-[#0b1f4d] text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4 lg:px-6">
        <div>
          <div className="inline-flex rounded-xl bg-white px-3 py-2"><Logo className="[&_img]:h-9" /></div>
          <p className="mt-4 max-w-xs text-sm leading-6 text-white/65">A simple way to discover local service professionals, request work and follow your booking.</p>
          <div className="mt-5 space-y-3 text-sm text-white/70">
            <p className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-orange-300" />{BRAND.defaultCity}</p>
            <a href={`tel:${BRAND.phone.replace(/\s/g, '')}`} className="flex items-center gap-2 hover:text-white"><Phone className="h-4 w-4 text-orange-300" />{BRAND.phone}</a>
            <a href={`mailto:${BRAND.email}`} className="flex items-center gap-2 hover:text-white"><Mail className="h-4 w-4 text-orange-300" />{BRAND.email}</a>
          </div>
        </div>
        <FooterLinks title="Company" links={companyLinks} />
        <FooterLinks title="Customers" links={customerLinks} />
        <FooterLinks title="Professionals" links={professionalLinks} />
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between lg:px-6">
          <p>© {new Date().getFullYear()} {BRAND.name}. All rights reserved.</p>
          <div className="flex flex-wrap gap-4"><Link href="/terms" className="hover:text-white">Terms</Link><Link href="/privacy" className="hover:text-white">Privacy</Link><Link href="/refund" className="hover:text-white">Refund policy</Link></div>
        </div>
      </div>
    </footer>
  );
}
