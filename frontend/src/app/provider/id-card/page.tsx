'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { IdCard, Printer, ShieldCheck, Store } from 'lucide-react';

type ProviderRecord = {
  _id: string; fullName?: string; shopName?: string; businessName?: string;
  profilePicture?: string; shopPhoto?: string; verificationStatus?: string;
  experienceYears?: number; rating?: number; reviewCount?: number;
  skills?: string[]; categories?: string[]; shopAddress?: { city?: string; state?: string };
};

export default function ProviderIdentityCardPage() {
  const { user, isLoggedIn } = useAuth();
  const [provider, setProvider] = useState<ProviderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!isLoggedIn) { setLoading(false); return; }
    api.get('/providers/me').then(({ data }) => setProvider(data.data || null))
      .catch(() => toast.error('Provider profile could not be loaded'))
      .finally(() => setLoading(false));
  }, [isLoggedIn]);
  const providerId = provider?._id;
  const publicUrl = providerId ? `https://servdeal.in/pro/${providerId}` : '';
  const qrUrl = publicUrl ? `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=1&color=0b1f4d&bgcolor=ffffff&data=${encodeURIComponent(publicUrl)}` : '';
  const printCard = () => window.print();

  if (loading) return <div className="p-8 text-center text-slate-500">Loading your identity card…</div>;
  if (!provider) return <Card className="mx-auto mt-8 max-w-lg p-8 text-center"><IdCard className="mx-auto h-12 w-12 text-brand-orange"/><h1 className="mt-3 text-xl font-bold text-brand-navy">Provider ID Card</h1><p className="mt-2 text-sm text-slate-500">Complete your provider profile first to generate your ServDeal identity card.</p></Card>;

  const verified = provider.verificationStatus === 'verified';
  return <div className="mx-auto max-w-xl space-y-4 py-4">
    <div className="flex items-center justify-between gap-3 print:hidden"><div><h1 className="text-2xl font-extrabold text-brand-navy">My Provider ID</h1><p className="text-sm text-slate-500">Digital identity · Scan to view public profile</p></div><Button onClick={printCard}><Printer className="mr-2 h-4 w-4"/>Download / Print</Button></div>
    <section id="servdeal-provider-id" className="mx-auto flex min-h-[538px] w-[340px] max-w-full flex-col overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-br from-[#0b1f4d] via-[#12356d] to-[#0b1f4d] p-4 text-white shadow-2xl print:rounded-none print:shadow-none">
      <header className="flex items-center justify-between border-b border-white/20 pb-4"><div><img src="/images/logo.png" alt="ServDeal" className="h-10 max-w-[132px] rounded-md bg-white p-1 object-contain"/></div><div className="rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-right"><p className="text-[10px] text-white/70">PROVIDER ID</p><p className="font-mono text-sm font-bold">SDP-{providerId?.slice(-8).toUpperCase()}</p></div></header>
      <div className="mt-4 flex items-center gap-3"><div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-white/70 bg-white/15">{provider.profilePicture || user?.avatar ? <img src={provider.profilePicture || user?.avatar} alt="Provider" className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center text-3xl font-bold">{(provider.fullName || user?.name || 'P')[0]}</div>}</div><div className="min-w-0"><h2 className="text-xl font-extrabold">{provider.fullName || user?.name || 'ServDeal Provider'}</h2><p className="mt-1 text-xs text-white/70">{provider.shopName || provider.businessName || 'Independent Service Provider'}</p><span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold ${verified ? 'bg-emerald-400/20 text-emerald-100' : 'bg-amber-300/20 text-amber-100'}`}><ShieldCheck className="h-3 w-3"/>{verified ? 'KYC verified' : 'Verification pending'}</span></div></div>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">{[[provider.experienceYears || 0,'Years exp.'],[Number(provider.rating || 0).toFixed(1),'Rating'],[provider.reviewCount || 0,'Reviews']].map(([v,l])=><div key={String(l)} className="rounded-xl bg-white/10 p-2"><p className="text-lg font-black">{v}</p><p className="text-[10px] text-white/70">{l}</p></div>)}</div>
      <div className="mt-4 flex items-end justify-between gap-3 border-t border-white/20 pt-4"><div className="min-w-0 space-y-1 text-xs text-white/80"><p className="break-all">{user?.phone || 'Phone not added'}</p><p className="break-all">{user?.email || 'Email not added'}</p><p>{provider.shopAddress?.city || user?.city || 'Service area'}{provider.shopAddress?.state ? `, ${provider.shopAddress.state}` : ''}</p><p className="mt-2 inline-flex items-center gap-1"><Store className="h-3 w-3"/> ServDeal Service Partner</p></div><div className="h-24 w-24 shrink-0 rounded-xl bg-white p-1">{qrUrl ? <img src={qrUrl} alt="Scan to view provider public profile" className="h-full w-full"/> : null}</div></div>
      <p className="mt-4 text-center text-[9px] tracking-wide text-white/55">Scan QR to view the provider&apos;s public ServDeal profile. Status is subject to change.</p>
    </section>
    <Card className="p-4"><h3 className="font-bold text-brand-navy">Service skills</h3><div className="mt-2 flex flex-wrap gap-2">{(provider.skills || provider.categories || []).map((skill) => <span key={skill} className="rounded-full bg-brand-navy/5 px-3 py-1 text-xs text-brand-navy">{skill}</span>)}</div><div className="mt-4 print:hidden"><Button variant="secondary" onClick={printCard}>Save as PDF</Button></div></Card>
    <style jsx global>{`@media print { @page { size: 54mm 85.6mm; margin: 0; } body { margin:0 !important; } body * { visibility:hidden !important; } #servdeal-provider-id, #servdeal-provider-id * { visibility:visible !important; } #servdeal-provider-id { position:absolute; left:0; top:0; width:54mm; height:85.6mm; min-height:85.6mm; box-sizing:border-box; padding:3mm; overflow:hidden; -webkit-print-color-adjust:exact; print-color-adjust:exact; } }`}</style>
  </div>;
}
