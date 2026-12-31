'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Star, Shield, Download, Printer } from 'lucide-react';
import { SkeletonPulse } from '@/components/ui/SkeletonCard';

interface WorkerCardData {
  cardId: string; name: string; photo?: string; email?: string; phone?: string; signature?: string;
  skills: string[]; rating: number; totalJobs: number; trustScore: number; verified: boolean;
  issueDate: string; expiryDate?: string; isActive?: boolean;
}

export default function WorkerCardPage() {
  const { isLoggedIn } = useAuth();
  const [card, setCard] = useState<WorkerCardData | null>(null);
  const [qr, setQr] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchCard = async () => {
    try { const { data } = await api.get('/worker-cards/me'); setCard(data.card); }
    catch { setCard(null); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (isLoggedIn) fetchCard(); else setLoading(false); }, [isLoggedIn]);

  useEffect(() => {
    if (!card?.cardId) return;
    const verificationUrl = `https://servdeal.in/worker/id/${encodeURIComponent(card.cardId)}`;
    setQr(`https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=1&color=0b1f4d&bgcolor=ffffff&data=${encodeURIComponent(verificationUrl)}`);
  }, [card?.cardId]);

  const createCard = async () => {
    try { const { data } = await api.post('/worker-cards'); setCard(data.card); toast.success('Digital worker ID created'); }
    catch (error: unknown) { toast.error((error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Could not create ID card'); }
  };

  const downloadCard = () => {
    const element = document.getElementById('servdeal-worker-id');
    if (!element) return;
    window.print();
  };

  if (loading) return <SkeletonPulse />;
  if (!card) return <div className="flex min-h-[60vh] items-center justify-center px-4"><Card className="max-w-md p-8 text-center"><Shield className="mx-auto h-12 w-12 text-brand-orange" /><h2 className="mt-4 text-xl font-bold text-brand-navy">Digital Worker ID Card</h2><p className="mt-2 text-sm text-slate-500">Generate your ServDeal identity card. A real QR code will open the public verification page.</p><Button className="mt-6" onClick={createCard}>Generate My Card</Button></Card></div>;

  return (
    <div className="mx-auto max-w-xl space-y-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden"><div><h1 className="text-2xl font-extrabold text-brand-navy">My Worker ID</h1><p className="text-sm text-slate-500">Digital identity card · Scan to verify</p></div><Button onClick={downloadCard}><Printer className="mr-2 h-4 w-4" /> Download / Print</Button></div>
      <div id="servdeal-worker-id" className="mx-auto flex min-h-[538px] w-[340px] max-w-full flex-col overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-br from-[#0b1f4d] via-[#12356d] to-[#0b1f4d] p-4 text-white shadow-2xl print:rounded-none print:shadow-none">
        <div className="flex items-center justify-between border-b border-white/20 pb-4"><div><img src="/images/logo.png" alt="ServDeal" className="h-10 max-w-[132px] rounded-md bg-white p-1 object-contain"/></div><div className="rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-right"><p className="text-[10px] text-white/70">WORKER ID</p><p className="font-mono text-sm font-bold">{card.cardId}</p></div></div>
        <div className="mt-4 flex items-center gap-3"><div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-white/70 bg-white/15">{card.photo ? <img src={card.photo} alt={card.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-3xl font-bold">{card.name?.[0]}</div>}</div><div className="min-w-0"><h2 className="text-2xl font-extrabold">{card.name}</h2><p className="mt-1 text-xs text-white/70">Authorized ServDeal Worker</p><div className="mt-2 flex flex-wrap gap-2">{card.verified ? <span className="rounded-full bg-emerald-400/20 px-2 py-1 text-xs font-bold text-emerald-100">Verified</span> : <span className="rounded-full bg-amber-300/20 px-2 py-1 text-xs font-bold text-amber-100">Verification pending</span>}<span className="inline-flex items-center gap-1 text-xs"><Star className="h-3 w-3 fill-amber-300 text-amber-300" /> {Number(card.rating || 0).toFixed(1)}</span></div></div></div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">{[[card.totalJobs || 0,'Jobs'],[card.trustScore || 0,'Trust score'],[card.skills?.length || 0,'Skills']].map(([value,label])=><div key={String(label)} className="rounded-xl bg-white/10 p-2"><p className="text-xl font-black">{value}</p><p className="text-[10px] text-white/70">{label}</p></div>)}</div>
        <div className="mt-4 flex items-end justify-between gap-3 border-t border-white/20 pt-4"><div className="min-w-0 space-y-1 text-xs text-white/80"><p className="break-all">{card.phone || 'Phone not added'}</p><p className="break-all">{card.email || 'Email not added'}</p><p>Issued: {new Date(card.issueDate).toLocaleDateString('en-IN')}</p><p>Valid: {card.expiryDate ? new Date(card.expiryDate).toLocaleDateString('en-IN') : 'Until deactivated'}</p>{card.signature && <img src={card.signature} alt="Worker signature" className="mt-2 h-8 max-w-28 object-contain" />}</div><div className="h-24 w-24 shrink-0 rounded-xl bg-white p-1">{qr ? <img src={qr} alt="Scan to verify worker ID" className="h-full w-full" /> : <div className="flex h-full items-center justify-center text-center text-[10px] text-slate-500">QR loading…</div>}</div></div>
        <p className="mt-4 text-center text-[9px] tracking-wide text-white/55">This card is a digital identity credential. Verify current status by scanning its QR code.</p>
      </div>
      <Card className="p-4"><h3 className="font-bold text-brand-navy">Registered skills</h3><div className="mt-2 flex flex-wrap gap-2">{card.skills?.map((skill) => <span key={skill} className="rounded-full bg-brand-navy/5 px-3 py-1 text-xs text-brand-navy">{skill}</span>)}</div><div className="mt-4 flex flex-wrap gap-2 print:hidden"><Button variant="secondary" onClick={downloadCard}><Download className="mr-2 h-4 w-4" /> Save as PDF</Button><Button variant="outline" onClick={() => navigator.clipboard.writeText(`https://servdeal.in/worker/id/${card.cardId}`).then(() => toast.success('Verification link copied')).catch(() => toast.error('Could not copy link'))}>Copy verification link</Button></div></Card>
      <style jsx global>{`@media print { body * { visibility: hidden !important; } #servdeal-worker-id, #servdeal-worker-id * { visibility: visible !important; } #servdeal-worker-id { position: absolute; left: 0; top: 0; width: 54mm; height: 85.6mm; min-height: 85.6mm; box-sizing: border-box; padding: 3mm; overflow: hidden; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
    </div>
  );
}
