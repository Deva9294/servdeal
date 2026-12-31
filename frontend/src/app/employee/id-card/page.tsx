'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { IdCard, Printer, ShieldCheck } from 'lucide-react';

type EmployeeUser = { _id: string; name: string; email: string; phone: string; role?: string; avatar?: string; isVerified?: boolean; createdAt?: string };
export default function EmployeeIdCardPage() {
  const { user, isLoggedIn } = useAuth();
  const [record, setRecord] = useState<EmployeeUser | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!isLoggedIn) { setLoading(false); return; }
    api.get('/users/me').then(({ data }) => setRecord(data.data || null))
      .catch(() => toast.error('Employee profile could not be loaded'))
      .finally(() => setLoading(false));
  }, [isLoggedIn]);
  const id = record?._id || '';
  const employeeId = id ? `SDE-${id.slice(-8).toUpperCase()}` : '';
  const verifyUrl = id ? `https://servdeal.in/employee/id/${id}` : '';
  const qr = verifyUrl ? `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=1&color=0b1f4d&bgcolor=ffffff&data=${encodeURIComponent(verifyUrl)}` : '';
  const print = () => window.print();
  if (loading) return <div className="p-8 text-center text-slate-500">Loading your employee ID…</div>;
  if (!record || record.role !== 'employee') return <Card className="mx-auto mt-8 max-w-lg p-8 text-center"><IdCard className="mx-auto h-12 w-12 text-brand-orange"/><h1 className="mt-3 text-xl font-bold text-brand-navy">Employee ID Card</h1><p className="mt-2 text-sm text-slate-500">This page is available to active employee accounts.</p></Card>;
  return <div className="mx-auto max-w-xl space-y-4 py-4">
    <div className="flex items-center justify-between gap-3 print:hidden"><div><h1 className="text-2xl font-extrabold text-brand-navy">My Employee ID</h1><p className="text-sm text-slate-500">Digital identity · Scan to verify</p></div><Button onClick={print}><Printer className="mr-2 h-4 w-4"/>Download / Print</Button></div>
    <section id="servdeal-employee-id" className="mx-auto flex min-h-[538px] w-[340px] max-w-full flex-col overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-br from-[#0b1f4d] via-[#12356d] to-[#0b1f4d] p-4 text-white shadow-2xl print:rounded-none print:shadow-none">
      <header className="flex items-center justify-between border-b border-white/20 pb-4"><div><img src="/images/logo.png" alt="ServDeal" className="h-10 max-w-[132px] rounded-md bg-white p-1 object-contain"/></div><div className="rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-right"><p className="text-[10px] text-white/70">EMPLOYEE ID</p><p className="font-mono text-sm font-bold">{employeeId}</p></div></header>
      <div className="mt-4 flex items-center gap-3"><div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-white/70 bg-white/15">{record.avatar || user?.avatar ? <img src={record.avatar || user?.avatar} alt="Employee" className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center text-3xl font-bold">{record.name?.[0]}</div>}</div><div className="min-w-0"><h2 className="text-2xl font-extrabold">{record.name}</h2><p className="mt-1 text-xs text-white/70">Authorized ServDeal Employee</p><span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold ${record.isVerified ? 'bg-emerald-400/20 text-emerald-100' : 'bg-amber-300/20 text-amber-100'}`}><ShieldCheck className="h-3 w-3"/>{record.isVerified ? 'Account verified' : 'Verification pending'}</span></div></div>
      <div className="mt-4 flex items-end justify-between gap-3 border-t border-white/20 pt-4"><div className="min-w-0 space-y-2 text-xs text-white/80"><p className="break-all">{record.phone || 'Phone not added'}</p><p className="break-all">{record.email || 'Email not added'}</p><p>Issued: {record.createdAt ? new Date(record.createdAt).toLocaleDateString('en-IN') : '—'}</p><p>Department: ServDeal Operations</p></div><div className="h-24 w-24 shrink-0 rounded-xl bg-white p-1"><img src={qr} alt="Scan to verify employee ID" className="h-full w-full"/></div></div>
      <p className="mt-4 text-center text-[9px] tracking-wide text-white/55">Verify current credential status by scanning the QR code. This card is not a government identity document.</p>
    </section>
    <Card className="p-4 print:hidden"><p className="text-sm text-slate-600">Your QR verification page shows only your name, role, profile photo and current account verification status. Contact details are not public.</p><Button className="mt-3" variant="secondary" onClick={print}>Save as PDF</Button></Card>
    <style jsx global>{`@media print { @page { size: 54mm 85.6mm; margin: 0; } body { margin:0 !important; } body * { visibility:hidden !important; } #servdeal-employee-id, #servdeal-employee-id * { visibility:visible !important; } #servdeal-employee-id { position:absolute; left:0; top:0; width:54mm; height:85.6mm; min-height:85.6mm; box-sizing:border-box; padding:3mm; overflow:hidden; -webkit-print-color-adjust:exact; print-color-adjust:exact; } }`}</style>
  </div>;
}
