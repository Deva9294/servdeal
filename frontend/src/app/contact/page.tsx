'use client';

import { useState } from 'react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { PageHero } from '@/components/content/PageHero';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { BRAND } from '@/lib/constants';
import { Mail, Phone, MapPin, MessageCircle, ArrowUpRight } from 'lucide-react';

export default function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
  const [status, setStatus] = useState<'idle' | 'email-ready'>('idle');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = [
      `Name: ${form.name}`,
      `Email: ${form.email}`,
      `Phone: ${form.phone}`,
      '',
      form.message,
    ].join('\n');
    const mailto = `mailto:${BRAND.email}?subject=${encodeURIComponent(form.subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailto;
    setStatus('email-ready');
  };

  return (
    <PublicLayout>
      <PageHero title="Talk to" highlight="our team" description="For booking questions, provider onboarding, partnerships or general enquiries, reach ServDeal through the contact details below." />
      <section className="pb-20">
        <div className="mx-auto max-w-7xl px-4 lg:px-6">
          <div className="grid gap-8 lg:grid-cols-[.8fr_1.2fr]">
            <div className="space-y-4">
              {[
                { icon: Phone, label: 'Call', value: BRAND.phone, href: `tel:${BRAND.phone.replace(/\s/g, '')}` },
                { icon: Mail, label: 'Email', value: BRAND.email, href: `mailto:${BRAND.email}` },
                { icon: MapPin, label: 'Service area', value: 'Rehti, Sehore, Madhya Pradesh and nearby areas', href: '/services' },
                { icon: MessageCircle, label: 'WhatsApp', value: 'Message ServDeal', href: `https://wa.me/${BRAND.whatsapp}` },
              ].map((item) => (
                <Card key={item.label} className="flex items-center gap-4 rounded-2xl border border-slate-100 p-5 shadow-sm">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-orange-50 text-brand-orange"><item.icon className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{item.label}</p><p className="mt-1 break-words font-semibold text-brand-navy">{item.value}</p></div>
                  <a href={item.href} target={item.href.startsWith('https://') ? '_blank' : undefined} rel={item.href.startsWith('https://') ? 'noopener noreferrer' : undefined} aria-label={`Open ${item.label}`} className="text-brand-orange"><ArrowUpRight className="h-5 w-5" /></a>
                </Card>
              ))}
            </div>
            <Card className="rounded-3xl border border-slate-100 p-6 shadow-sm md:p-9">
              <h2 className="text-2xl font-bold text-brand-navy">Send an enquiry</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Submit this form to open a pre-filled email in your device&apos;s mail app. Your message is not sent until you press Send in that app.</p>
              <form onSubmit={handleSubmit} className="mt-7 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><label className="mb-1.5 block text-sm font-medium text-slate-700">Full name</label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" /></div>
                  <div><label className="mb-1.5 block text-sm font-medium text-slate-700">Mobile number</label><Input required type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Your phone number" /></div>
                </div>
                <div><label className="mb-1.5 block text-sm font-medium text-slate-700">Email address</label><Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></div>
                <div><label className="mb-1.5 block text-sm font-medium text-slate-700">Subject</label><Input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="How can we help?" /></div>
                <div><label className="mb-1.5 block text-sm font-medium text-slate-700">Message</label><textarea required minLength={10} rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Include your booking reference if relevant..." className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-brand-orange focus:ring-2 focus:ring-orange-100" /></div>
                {status === 'email-ready' && <p role="status" className="text-sm font-medium text-emerald-700">Your email app should have opened. Review the message and press Send to contact ServDeal.</p>}
                <Button type="submit" className="w-full sm:w-auto">Continue to email <ArrowUpRight className="ml-2 h-4 w-4" /></Button>
              </form>
            </Card>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}