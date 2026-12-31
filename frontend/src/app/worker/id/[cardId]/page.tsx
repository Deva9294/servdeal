import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ShieldCheck, ShieldAlert, UserRound, CalendarDays } from 'lucide-react';
import { API_URL, SITE_URL } from '@/lib/constants';

type Card = { cardId: string; name: string; photo?: string; email?: string; phone?: string; skills?: string[]; verified: boolean; isActive: boolean; issueDate?: string; expiryDate?: string; verificationDate?: string; verifiedBy?: { name?: string } };
async function getCard(cardId: string): Promise<Card | null> {
  try { const response = await fetch(`${API_URL.replace(/\/$/, '')}/worker-cards/${encodeURIComponent(cardId)}`, { cache: 'no-store' }); if (!response.ok) return null; const payload = await response.json(); return payload.card || null; }
  catch { return null; }
}
export async function generateMetadata({ params }: { params: Promise<{ cardId: string }> }): Promise<Metadata> {
  const { cardId } = await params; const card = await getCard(cardId);
  return { title: card ? `Worker ID Verification ${card.cardId} | ServDeal` : 'Worker ID not found', robots: { index: false, follow: false }, alternates: { canonical: `${SITE_URL}/worker/id/${encodeURIComponent(cardId)}` } };
}
export default async function WorkerIdVerificationPage({ params }: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await params; const card = await getCard(cardId); if (!card) notFound();
  const active = card.isActive && (!card.expiryDate || new Date(card.expiryDate).getTime() >= Date.now());
  const verified = active && card.verified;
  return <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12"><section className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl"><div className="bg-brand-navy p-6 text-white"><p className="text-xs font-bold tracking-[0.2em] text-orange-200">SERVDEAL DIGITAL ID</p><h1 className="mt-2 text-2xl font-extrabold">Worker verification</h1><p className="mt-1 font-mono text-sm text-white/70">{card.cardId}</p></div><div className="p-6"><div className={`flex items-center gap-3 rounded-2xl p-4 ${verified ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>{verified ? <ShieldCheck className="h-8 w-8" /> : <ShieldAlert className="h-8 w-8" />}<div><p className="font-bold">{verified ? 'Active · Verified' : 'Not valid · Verification required'}</p><p className="text-xs opacity-80">{verified ? 'This card is active and verified in ServDeal records.' : 'This card is inactive, expired or not yet verified.'}</p></div></div><div className="mt-5 flex items-center gap-4"><div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-slate-100">{card.photo ? <img src={card.photo} alt={card.name} className="h-full w-full object-cover" /> : <UserRound className="h-8 w-8 text-slate-400" />}</div><div><h2 className="text-xl font-bold text-brand-navy">{card.name}</h2><p className="text-sm text-slate-500">ServDeal Worker</p></div></div><div className="mt-5 space-y-3 text-sm text-slate-600"><p><strong>Phone:</strong> {card.phone || 'Not available'}</p><p><strong>Email:</strong> {card.email || 'Not available'}</p><p><strong>Skills:</strong> {card.skills?.join(', ') || 'Not listed'}</p><p className="flex items-center gap-2"><CalendarDays className="h-4 w-4" /> Issued {card.issueDate ? new Date(card.issueDate).toLocaleDateString('en-IN') : '—'}</p>{card.verificationDate && <p>Verified on {new Date(card.verificationDate).toLocaleDateString('en-IN')} {card.verifiedBy?.name ? `by ${card.verifiedBy.name}` : ''}</p>}</div><p className="mt-6 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-400">This page confirms the current card status from ServDeal records. It does not replace government identity documents.</p></div></section></main>;
}
