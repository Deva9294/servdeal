'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, ShieldCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import toast from 'react-hot-toast';

type CardData = {
  cardNumber: string; role: string; roleLabel: string; name: string; email: string; phone: string;
  photo?: string; signature?: string; issuedAt?: string; verificationStatus: string;
  designation?: string; organisation?: string; skills?: string[]; experienceYears?: number;
  address?: { line1?: string; city?: string; state?: string; pincode?: string };
};

const roleTheme: Record<string, { accent: string; soft: string; label: string }> = {
  provider: { accent: '#f97316', soft: '#fff7ed', label: 'PROVIDER IDENTITY' },
  worker: { accent: '#0f766e', soft: '#ecfdf5', label: 'WORKER IDENTITY' },
  employee: { accent: '#1d4ed8', soft: '#eff6ff', label: 'EMPLOYEE IDENTITY' },
};

const statusLabel = (value: string) => value === 'verified' ? 'ADMIN VERIFIED' : value === 'account-verified' ? 'ACCOUNT VERIFIED' : value === 'rejected' ? 'VERIFICATION REJECTED' : 'VERIFICATION PENDING';

export default function IdentityCardPage() {
  const router = useRouter();
  const { user, isLoggedIn, isInitializing } = useAuth();
  const [data, setData] = useState<CardData | null>(null);
  const [signature, setSignature] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get('/identity-cards/me');
      setData(response.data.data);
      setSignature(response.data.data.signature || response.data.data.name || '');
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || 'ID Card profile could not be loaded.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!isInitializing && !isLoggedIn) router.replace('/login?redirect=/identity-card');
    else if (!isInitializing && isLoggedIn && ['provider', 'worker', 'employee'].includes(user?.role || '')) void load();
    else if (!isInitializing && isLoggedIn) router.replace('/dashboard');
  }, [isInitializing, isLoggedIn, user?.role, router, load]);

  const saveSignature = async () => {
    setSaving(true);
    try {
      await api.patch('/identity-cards/me', { signature });
      toast.success('Signature saved.');
      await load();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || 'Signature could not be saved.');
    } finally { setSaving(false); }
  };

  if (isInitializing || !isLoggedIn || loading) return <div className="mx-auto max-w-3xl p-8 text-sm text-slate-500">Loading your ServDeal ID Card…</div>;
  if (!data) return <div className="mx-auto max-w-3xl p-6"><Card className="space-y-3 p-6"><h1 className="text-xl font-bold text-brand-navy">Complete your profile first</h1><p className="text-sm text-slate-600">Your ID Card is generated from your verified ServDeal account and role profile. Complete the profile details, then reload this page.</p><Button onClick={() => router.push(user?.role === 'worker' ? '/worker/profile' : user?.role === 'provider' ? '/provider/profile' : '/employee')}>Open Profile</Button><Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Try again</Button></Card></div>;

  const theme = roleTheme[data.role] || roleTheme.employee;
  const address = [data.address?.line1, data.address?.city, data.address?.state, data.address?.pincode].filter(Boolean).join(', ');
  const verified = data.verificationStatus === 'verified' || data.verificationStatus === 'account-verified';
  const rejected = data.verificationStatus === 'rejected';

  return <div className="mx-auto max-w-4xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-brand-orange">ServDeal Identity Centre</p><h1 className="mt-1 text-2xl font-bold text-brand-navy">My Digital ID Card</h1><p className="mt-1 text-sm text-slate-500">Review your details and print or save the card as a PDF.</p></div>
      <Button onClick={() => window.print()}><Download className="mr-2 h-4 w-4" />Download / Print ID</Button>
    </div>

    <div className="print-card-wrap">
      <div className="id-card" style={{ '--card-accent': theme.accent, '--card-soft': theme.soft } as React.CSSProperties}>
        <div className="id-card-top"><div className="brand-mark">SD</div><div className="brand-copy"><strong>SERVDEAL</strong><span>FIXING PROBLEMS, DELIVERING TRUST</span></div><span className="id-card-type">{theme.label}</span></div>
        <div className="id-card-main">
          <div className="id-photo">{data.photo ? <img src={data.photo} alt="ID holder" /> : <span>{data.name?.slice(0, 1).toUpperCase()}</span>}</div>
          <div className="id-details"><p className="id-name">{data.name}</p><p className="id-designation">{data.designation || data.roleLabel}</p><p className="id-number">{data.cardNumber}</p><div className="id-contact"><span>{data.phone || 'Mobile not added'}</span><span>{data.email}</span></div></div>
          <div className="id-status"><span className={verified ? 'verified-dot' : rejected ? 'rejected-dot' : 'pending-dot'} />{statusLabel(data.verificationStatus)}</div>
        </div>
        <div className="id-card-bottom"><div><span className="id-caption">ORGANISATION</span><strong>{data.organisation || 'ServDeal Solution Pvt Ltd'}</strong><span className="id-caption">SKILLS / ROLE</span><strong>{(data.skills || []).slice(0, 3).join(' • ') || data.roleLabel}</strong>{data.experienceYears ? <span className="id-caption">{data.experienceYears} years experience</span> : null}{address ? <span className="id-address">{address}</span> : null}</div><div className="id-signature"><span>{data.signature || 'Signature pending'}</span><small>Cardholder signature</small><small>Issued: {data.issuedAt ? new Date(data.issuedAt).toLocaleDateString('en-IN') : 'Not issued'}</small></div></div>
        <div className="id-card-footer"><span>servdeal.in</span><span>For ServDeal identification only</span></div>
      </div>
    </div>

    <Card className="space-y-3 p-5 no-print"><div><h2 className="font-semibold text-brand-navy">Personalise your ID Card</h2><p className="mt-1 text-sm text-slate-500">Your name, email, mobile and photo come from your account profile. Signature must match your registered name.</p></div><label className="block text-sm font-medium text-slate-700">Full-name signature<Input value={signature} onChange={(event) => setSignature(event.target.value)} placeholder="Enter your registered full name" /></label><Button disabled={saving || signature.trim().toLowerCase() !== data.name.trim().toLowerCase()} onClick={() => void saveSignature()}>{saving ? 'Saving…' : 'Save signature'}</Button><p className="text-xs text-slate-500">To update your photo or contact information, use your normal profile settings. Mobile/email changes require the separate verification process.</p></Card>

    <style jsx global>{`
      .id-card{width:100%;max-width:760px;min-height:420px;margin:auto;padding:25px 28px;border-radius:22px;background:linear-gradient(135deg,#fff 0%,var(--card-soft) 100%);border:1px solid #dbe3ee;box-shadow:0 16px 40px rgba(15,23,42,.13);color:#0b1f4d;position:relative;overflow:hidden;font-family:Arial,sans-serif}
      .id-card:before{content:'';position:absolute;width:240px;height:240px;border-radius:50%;right:-110px;top:-115px;background:var(--card-accent);opacity:.12}
      .id-card-top{display:flex;align-items:center;gap:12px;border-bottom:2px solid var(--card-accent);padding-bottom:16px;position:relative}
      .brand-mark{height:48px;width:48px;border-radius:13px;background:#0b1f4d;color:#fff;display:grid;place-items:center;font-weight:900;font-size:20px;border-bottom:4px solid #ff7a00}
      .brand-copy{display:flex;flex-direction:column;gap:3px}.brand-copy strong{font-size:20px;letter-spacing:2px}.brand-copy span{font-size:8px;letter-spacing:1px;color:#64748b}
      .id-card-type{margin-left:auto;font-size:10px;font-weight:800;letter-spacing:1.2px;color:var(--card-accent);text-align:right}
      .id-card-main{display:grid;grid-template-columns:112px 1fr;gap:18px;align-items:center;padding:23px 0 18px;position:relative}
      .id-photo{width:108px;height:126px;border:3px solid var(--card-accent);border-radius:13px;overflow:hidden;background:#e2e8f0;display:grid;place-items:center;font-size:42px;font-weight:800;color:#64748b}.id-photo img{width:100%;height:100%;object-fit:cover}
      .id-name{font-size:24px;font-weight:800;line-height:1.1;margin:0}.id-designation{margin:6px 0;color:var(--card-accent);font-size:12px;font-weight:800;letter-spacing:.7px}.id-number{font-family:monospace;font-size:14px;font-weight:800;letter-spacing:1px;margin:9px 0}
      .id-contact{display:flex;flex-direction:column;gap:4px;font-size:11px;color:#475569;overflow-wrap:anywhere}.id-status{grid-column:1/-1;display:flex;align-items:center;gap:7px;font-size:9px;font-weight:800;letter-spacing:.7px;color:#334155}
      .verified-dot,.pending-dot{height:8px;width:8px;border-radius:50%;background:#16a34a} .pending-dot{background:#f59e0b}.rejected-dot{background:#dc2626}
      .id-card-bottom{border-top:1px solid #cbd5e1;padding-top:14px;display:flex;justify-content:space-between;gap:15px;font-size:10px;position:relative}.id-card-bottom>div:first-child{display:flex;flex-direction:column;gap:5px;max-width:65%}.id-caption{font-size:8px;font-weight:800;letter-spacing:1px;color:#64748b;margin-top:3px}.id-address{color:#64748b}.id-signature{min-width:130px;display:flex;flex-direction:column;align-items:flex-end;justify-content:flex-end;gap:4px}.id-signature span{font-family:cursive;font-size:19px;font-style:italic;color:#1e293b}.id-signature small{font-size:8px;color:#64748b}
      .id-card-footer{display:flex;justify-content:space-between;border-top:1px solid #cbd5e1;margin-top:13px;padding-top:9px;font-size:8px;color:#64748b;letter-spacing:.3px}
      @media(max-width:520px){.id-card{padding:17px;min-height:0}.id-card-top{gap:8px}.brand-mark{width:39px;height:39px}.brand-copy strong{font-size:16px}.brand-copy span{font-size:6px}.id-card-type{font-size:8px}.id-card-main{grid-template-columns:78px 1fr;gap:11px;padding:16px 0 12px}.id-photo{width:76px;height:92px}.id-name{font-size:18px}.id-designation{font-size:9px}.id-number{font-size:11px}.id-contact{font-size:9px}.id-card-bottom{font-size:9px}.id-signature{min-width:95px}.id-signature span{font-size:15px}}
      @media print{@page{size:A4;margin:12mm}body{background:#fff!important}.no-print,header,nav,aside{display:none!important}.print-card-wrap{padding:0!important}.id-card{box-shadow:none;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}.id-card-wrap{margin:0}.id-card{max-width:760px}}
    `}</style>
  </div>;
}
