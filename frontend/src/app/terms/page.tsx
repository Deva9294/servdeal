import type { Metadata } from "next";
import Link from "next/link";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageHero } from "@/components/content/PageHero";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "Read the general terms for using ServDeal, creating an account, booking services and communicating through the platform.",
};

const sections = [
  ["1. Using the platform", "By accessing ServDeal, you agree to use the platform lawfully and provide accurate information. You must be legally able to enter into the relevant transaction. An account may be restricted where required for security, legal or platform-integrity reasons."],
  ["2. Marketplace role", "ServDeal provides digital tools for discovering services, requesting bookings and communicating with service professionals. A professional's profile, availability or listing is not a guarantee that a booking will be accepted or that a particular outcome will be achieved."],
  ["3. Bookings and pricing", "Review the service description, professional-specific price, labour or travel charges, taxes, schedule and booking terms before confirming. The final details displayed in the booking confirmation form the record for that request."],
  ["4. Payments and refunds", "Use only the payment methods presented in the official checkout. Cancellation eligibility, charges and refund decisions depend on the booking status and applicable booking terms. See the Cancellation and Refund Information page for the support process."],
  ["5. Customer and professional responsibilities", "Customers should provide a safe and accurate service location and describe the work requested. Professionals should keep their profile, availability, service information and required documents accurate, and communicate material changes promptly."],
  ["6. Safety and account security", "Do not share passwords, OTPs or payment credentials. Report suspicious activity, unsafe conduct or inaccurate account information through the support channels."],
  ["7. Changes and availability", "Service categories, features and coverage may change as the network develops. We may update these terms; the version published on this page applies from its stated update date, subject to applicable law."],
  ["8. Contact", "For questions about these terms or a specific booking, contact ServDeal through the Contact page and include the relevant booking reference where applicable."],
];

export default function TermsPage() {
  return (
    <PublicLayout>
      <PageHero title="Terms of" highlight="use" description="The basic expectations for using ServDeal and arranging services through the platform." />
      <section className="pb-20"><div className="mx-auto max-w-4xl px-4 lg:px-6">
        <p className="mb-8 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">General platform terms. For booking-specific cancellation, payment and service conditions, review the information shown during booking and in your account.</p>
        <div className="space-y-8">{sections.map(([heading, body]) => <section key={heading} className="border-b border-slate-100 pb-7"><h2 className="text-xl font-bold text-brand-navy">{heading}</h2><p className="mt-3 text-sm leading-8 text-slate-600">{body}</p></section>)}</div>
        <p className="mt-8 text-xs text-slate-500">Updated: 1 January 2027</p>
        <nav className="mt-8 flex flex-wrap gap-5 border-t border-slate-200 pt-6 text-sm"><Link className="text-brand-orange hover:underline" href="/privacy">Privacy policy</Link><Link className="text-brand-orange hover:underline" href="/refund">Cancellation and refunds</Link><Link className="text-brand-orange hover:underline" href="/contact">Contact</Link></nav>
      </div></section>
    </PublicLayout>
  );
}