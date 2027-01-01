import type { Metadata } from "next";
import Link from "next/link";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageHero } from "@/components/content/PageHero";
import { Card } from "@/components/ui/Card";
import { AlertCircle, ClipboardList, CreditCard, MessageSquare } from "lucide-react";

export const metadata: Metadata = {
  title: "Cancellation and Refund Information",
  description: "Understand how to review booking cancellation terms and raise a refund or payment support request with ServDeal.",
};

const steps = [
  { icon: ClipboardList, title: "Check your booking", text: "Open the booking details and review its current status, cancellation option and any policy displayed for that booking." },
  { icon: MessageSquare, title: "Raise a support request", text: "If a service was not delivered as expected or a payment needs review, contact support with your booking reference and relevant details." },
  { icon: CreditCard, title: "Review the decision", text: "The team will assess the booking and payment record. If a refund is approved, the applicable amount and processing details will be communicated through the available support channel." },
];

export default function RefundPolicyPage() {
  return (
    <PublicLayout>
      <PageHero title="Cancellations &" highlight="refunds" description="A clear route to review booking terms, report a concern and follow up on a payment." />
      <section className="pb-20">
        <div className="mx-auto max-w-5xl px-4 lg:px-6">
          <Card className="flex gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-none"><AlertCircle className="h-6 w-6 shrink-0 text-amber-700" /><p className="text-sm leading-7 text-amber-950">Refunds are not automatic or unconditional. Eligibility, cancellation charges and refund amounts depend on the booking status, payment record and the terms presented for that booking, subject to applicable law.</p></Card>
          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {steps.map((step, i) => <Card key={step.title} className="rounded-2xl border border-slate-100 p-6 shadow-sm"><span className="text-xs font-bold uppercase tracking-widest text-brand-orange">Step 0{i + 1}</span><div className="mt-4 grid h-11 w-11 place-items-center rounded-xl bg-orange-50 text-brand-orange"><step.icon className="h-5 w-5" /></div><h2 className="mt-4 font-bold text-brand-navy">{step.title}</h2><p className="mt-2 text-sm leading-7 text-slate-600">{step.text}</p></Card>)}
          </div>
          <div className="mt-9 rounded-3xl bg-[#0b1f4d] p-8 text-white"><h2 className="text-2xl font-bold">Need a booking or payment review?</h2><p className="mt-3 max-w-2xl text-sm leading-7 text-white/75">Sign in and create a support request with your booking reference. Please do not share passwords, OTPs or full payment credentials with anyone.</p><div className="mt-6 flex flex-wrap gap-3"><Link href="/dashboard/support" className="rounded-xl bg-brand-orange px-5 py-3 text-sm font-semibold">Open support</Link><Link href="/contact" className="rounded-xl border border-white/25 px-5 py-3 text-sm font-semibold">Contact ServDeal</Link></div></div>
        </div>
      </section>
    </PublicLayout>
  );
}