'use client';

import Link from 'next/link';
import { Apple, ArrowUpRight, Download, Mail, MapPin, Phone, Smartphone } from 'lucide-react';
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
  return (
    <div>
      <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-white/90">{title}</h2>
      <ul className="mt-5 space-y-3.5">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="text-sm text-white/60 transition-colors hover:text-orange-200">{link.label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="relative isolate overflow-hidden bg-[#071735] text-white">
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-40 h-96 w-96 rounded-full bg-[#ff7a00]/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 left-1/4 h-80 w-80 rounded-full bg-blue-400/10 blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-4 pb-10 pt-14 sm:px-6 lg:px-8 lg:pt-16">
        <div className="grid gap-11 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.8fr_0.9fr_0.9fr] lg:gap-12">
          <div>
            <div className="inline-flex rounded-2xl border border-white/70 bg-white px-3.5 py-2.5 shadow-[0_12px_35px_rgba(0,0,0,0.16)]">
              <Logo className="[&_img]:h-9" />
            </div>
            <p className="mt-5 max-w-sm text-sm leading-7 text-white/65">
              Discover trusted local professionals, book services with confidence and stay updated at every step.
            </p>
            <div className="mt-6 space-y-3.5 text-sm text-white/70">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-300" />
                <div>
                  <p className="font-semibold text-white">Registered Office</p>
                  <p className="mt-1 leading-6 text-white/60">Rehti, District Sehore, M.P. 466446, India</p>
                </div>
              </div>
              <a href={`tel:${BRAND.phone.replace(/\\s/g, '')}`} className="flex items-center gap-3 transition-colors hover:text-white">
                <Phone className="h-4 w-4 shrink-0 text-orange-300" />{BRAND.phone}
              </a>
              <a href={`mailto:${BRAND.email}`} className="flex items-center gap-3 transition-colors hover:text-white">
                <Mail className="h-4 w-4 shrink-0 text-orange-300" />{BRAND.email}
              </a>
            </div>
          </div>

          <FooterLinks title="Company" links={companyLinks} />
          <FooterLinks title="For customers" links={customerLinks} />
          <FooterLinks title="For professionals" links={professionalLinks} />
        </div>

        <section aria-labelledby="footer-apps-title" className="mt-14 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.09] via-white/[0.045] to-white/[0.025] p-5 shadow-[0_22px_70px_rgba(0,0,0,0.18)] backdrop-blur-xl sm:p-7">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-orange-300">ServDeal on mobile</p>
              <h2 id="footer-apps-title" className="mt-2 text-xl font-bold tracking-tight text-white sm:text-2xl">Your trusted services, one tap away.</h2>
              <p className="mt-2 text-sm leading-6 text-white/60">We’re preparing the mobile app experience for Android and iOS. Official store and APK download links will appear here when releases are published.</p>
            </div>
            <div className="grid w-full gap-3 sm:grid-cols-2 lg:max-w-[470px]">
              <div className="flex min-h-[82px] items-center gap-3 rounded-2xl border border-white/10 bg-[#071735]/70 px-4 py-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#ff7a00]/15 text-orange-300"><Smartphone className="h-5 w-5" /></span>
                <span className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Android app</span>
                  <span className="mt-1 block text-sm font-semibold text-white">Coming soon</span>
                  <span className="mt-0.5 block text-xs text-white/45">Official APK release</span>
                </span>
                <Download className="ml-auto h-4 w-4 shrink-0 text-white/35" />
              </div>
              <div className="flex min-h-[82px] items-center gap-3 rounded-2xl border border-white/10 bg-[#071735]/70 px-4 py-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/10 text-white"><Apple className="h-5 w-5" /></span>
                <span className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">iOS app</span>
                  <span className="mt-1 block text-sm font-semibold text-white">Coming soon</span>
                  <span className="mt-0.5 block text-xs text-white/45">App Store release</span>
                </span>
                <ArrowUpRight className="ml-auto h-4 w-4 shrink-0 text-white/35" />
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="relative border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} {BRAND.name}. All rights reserved.</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/terms" className="transition-colors hover:text-white">Terms</Link>
            <Link href="/privacy" className="transition-colors hover:text-white">Privacy</Link>
            <Link href="/refund" className="transition-colors hover:text-white">Refund policy</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
