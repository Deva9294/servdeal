'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, ExternalLink, Share2, Store } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export default function ProviderStorefrontPage() {
  const [providerId, setProviderId] = useState('');
  const [loading, setLoading] = useState(true);
  const shareUrl = providerId ? `https://servdeal.in/pro/${providerId}` : '';

  useEffect(() => {
    api.get('/providers/me')
      .then(({ data }) => setProviderId(data.data?._id || ''))
      .catch(() => toast.error('Provider profile could not be loaded'))
      .finally(() => setLoading(false));
  }, []);

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Storefront link copied');
    } catch {
      toast.error('Clipboard access unavailable. Copy the link manually.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div><p className="text-xs font-bold uppercase tracking-widest text-brand-orange">Grow your business</p><h1 className="mt-1 text-2xl font-extrabold text-brand-navy">My Public Storefront</h1><p className="mt-2 text-sm text-slate-500">Share your verified ServDeal profile with customers. Your public page shows your approved profile and services.</p></div>
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex items-center gap-3"><div className="rounded-2xl bg-orange-50 p-3 text-brand-orange"><Store className="h-6 w-6" /></div><div><h2 className="font-bold text-brand-navy">Your shareable profile link</h2><p className="text-xs text-slate-500">Customers can open this link without signing in.</p></div></div>
        {loading ? <p className="text-sm text-slate-500">Preparing your storefront link…</p> : providerId ? <><div className="break-all rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{shareUrl}</div><div className="flex flex-wrap gap-3"><Button onClick={copyLink}><Copy className="mr-2 h-4 w-4" /> Copy link</Button><Link href={`/pro/${providerId}`} target="_blank" rel="noreferrer"><Button variant="secondary"><ExternalLink className="mr-2 h-4 w-4" /> Preview storefront</Button></Link><Button variant="outline" onClick={() => { if (navigator.share) navigator.share({ title: 'My ServDeal Storefront', url: shareUrl }).catch(() => undefined); else copyLink(); }}><Share2 className="mr-2 h-4 w-4" /> Share</Button></div></> : <p className="text-sm text-amber-700">Complete your provider profile to generate a public storefront link.</p>}
      </Card>
      <Card className="p-5"><h2 className="font-bold text-brand-navy">Keep your storefront ready</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600"><li>Keep your KYC and shop verification up to date.</li><li>Add clear profile and shop photos.</li><li>Select the services you actually provide and maintain accurate prices.</li><li>Public visibility is limited to verified providers.</li></ul><Link href="/provider/profile" className="mt-4 inline-block text-sm font-bold text-brand-orange">Update profile →</Link></Card>
    </div>
  );
}
