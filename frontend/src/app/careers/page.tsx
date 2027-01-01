import type { Metadata } from "next";
import Link from "next/link";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PageHero } from "@/components/content/PageHero";
import { Card } from "@/components/ui/Card";
import { BRAND } from "@/lib/constants";
import { ArrowRight, BriefcaseBusiness, HardHat, Users } from "lucide-react";

export const metadata: Metadata = {
  title: "Careers and Opportunities",
  description: "Explore professional and team opportunities with ServDeal. Join the local service network or contact our team.",
};

export default function CareersPage() {
  return (
    <PublicLayout>
      <PageHero title="Grow with" highlight="ServDeal" description="Help make local services easier to access while building skills, professional relationships and meaningful work." />
      <section className="pb-20">
        <div className="mx-auto max-w-6xl px-4 lg:px-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="rounded-3xl border border-slate-100 p-8 shadow-sm">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-orange-50 text-brand-orange"><HardHat className="h-6 w-6" /></div>
              <h2 className="mt-5 text-xl font-bold text-brand-navy">Become a service professional</h2>
              <p className="mt-3 text-sm leading-7 text-slate-600">Create a professional profile, share the services and skills you offer, complete the onboarding steps and manage customer requests through your provider workspace. Approval and booking availability depend on verification and local demand.</p>
              <Link href="/provider/register" className="mt-6 inline-flex items-center gap-2 font-semibold text-brand-orange hover:underline">Start provider registration <ArrowRight className="h-4 w-4" /></Link>
            </Card>
            <Card className="rounded-3xl border border-slate-100 p-8 shadow-sm">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-brand-navy"><Users className="h-6 w-6" /></div>
              <h2 className="mt-5 text-xl font-bold text-brand-navy">Explore worker opportunities</h2>
              <p className="mt-3 text-sm leading-7 text-slate-600">Workers can build a skills profile and explore relevant opportunities where available. Keep your profile information accurate and follow the platform&apos;s verification and safety requirements.</p>
              <Link href="/signup" className="mt-6 inline-flex items-center gap-2 font-semibold text-brand-orange hover:underline">Create an account <ArrowRight className="h-4 w-4" /></Link>
            </Card>
          </div>
          <Card className="mt-8 rounded-3xl bg-[#0b1f4d] p-8 text-white md:p-10">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-2xl"><div className="flex items-center gap-2 text-orange-200"><BriefcaseBusiness className="h-5 w-5" /><span className="text-sm font-semibold uppercase tracking-wider">Team opportunities</span></div><h2 className="mt-3 text-2xl font-bold">Interested in working with our team?</h2><p className="mt-3 text-sm leading-7 text-white/75">We do not publish unverified vacancies on this page. For current openings, collaboration proposals or your profile, contact the team directly.</p></div>
              <a href={`mailto:${BRAND.email}?subject=Career%20or%20Collaboration%20Enquiry`} className="inline-flex shrink-0 items-center justify-center rounded-xl bg-brand-orange px-6 py-3 font-semibold text-white hover:bg-orange-600">Email our team</a>
            </div>
          </Card>
          <p className="mt-6 text-center text-xs text-slate-500">ServDeal does not guarantee employment, income or a minimum number of customer requests through registration.</p>
        </div>
      </section>
    </PublicLayout>
  );
}