import type { Metadata } from "next";
import Link from "next/link";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageHero } from "@/components/content/PageHero";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Understand the types of information ServDeal uses to operate accounts, service bookings, payments and support.",
};

const sections = [
  ["1. Information you provide", "Depending on how you use ServDeal, this may include your name, contact details, account information, saved service addresses, profile details, documents submitted for verification, booking information, messages and support requests."],
  ["2. Location and booking information", "Location information may be used when you choose GPS-based discovery, provide a service address or use booking-related location features. You can use manual address entry where it is offered. Device location permission can be managed through your device settings."],
  ["3. Payments", "Payments are processed through the payment options presented in the checkout flow. ServDeal may receive transaction references, status and related payment records needed to reconcile bookings and provide support. Do not send full card details, UPI PINs or OTPs in support messages."],
  ["4. How information is used", "Information is used to create and secure accounts, show relevant services, arrange and manage bookings, support payments and refunds, communicate booking updates, handle complaints, prevent misuse and improve the platform."],
  ["5. Sharing and service providers", "Information may be shared with the service professional involved in a booking to the extent needed to arrange and deliver the requested service, and with technology or payment providers supporting platform operations. Information may also be disclosed where required by law."],
  ["6. Retention and security", "Information is retained for as long as reasonably needed for the purposes described here, including operational, dispute-resolution, accounting and legal requirements. We use safeguards intended to protect information, but no internet service can promise absolute security."],
  ["7. Your choices", "You can review and update available account and profile details through the platform. You may manage device permissions, including location and notifications, through your browser or device settings. Some records may need to be retained where required for legal or legitimate operational reasons."],
  ["8. Contact about privacy", "For a privacy question or request, contact ServDeal through the Contact page. Include enough information for the team to identify the relevant account, but never include your password or OTP."],
];

export default function PrivacyPage() {
  return (
    <PublicLayout>
      <PageHero title="Your privacy" highlight="matters" description="How information helps ServDeal operate accounts, connect bookings and support customers and professionals." />
      <section className="pb-20"><div className="mx-auto max-w-4xl px-4 lg:px-6">
        <div className="mb-8 rounded-2xl border border-blue-100 bg-blue-50 p-5 text-sm leading-7 text-blue-950">This policy describes the main information flows associated with using the platform. The information collected can vary depending on the features you choose to use.</div>
        <div className="space-y-8">{sections.map(([heading, body]) => <section key={heading} className="border-b border-slate-100 pb-7"><h2 className="text-xl font-bold text-brand-navy">{heading}</h2><p className="mt-3 text-sm leading-8 text-slate-600">{body}</p></section>)}</div>
        <p className="mt-8 text-xs text-slate-500">Updated: 1 January 2027</p>
        <nav className="mt-8 flex flex-wrap gap-5 border-t border-slate-200 pt-6 text-sm"><Link className="text-brand-orange hover:underline" href="/terms">Terms of use</Link><Link className="text-brand-orange hover:underline" href="/contact">Privacy contact</Link></nav>
      </div></section>
    </PublicLayout>
  );
}