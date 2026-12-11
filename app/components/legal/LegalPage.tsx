import type { ReactNode } from "react";
import Navbar from "@/app/components/landing/Navbar";
import LandingFooter from "@/app/components/landing/LandingFooter";
import { LEGAL_LAST_UPDATED } from "@/lib/legal";

// Shared shell for the public Privacy, Terms, Cookie and Security pages.
// The policy text in these pages is CareVault's own draft and should be
// reviewed by Nigerian counsel before it is relied on.
export { LEGAL_LAST_UPDATED };
export const CONTACT_EMAIL = "info@carevault.com.ng";
export const CONTACT_ADDRESS = "8b Dipo Awolesi Street, Magodo, Lagos, Nigeria";

export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="bg-white text-slate-900 antialiased">
      <Navbar />
      <main className="max-w-3xl mx-auto px-6 lg:px-8 pt-32 pb-24">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-600 mb-4">CareVault</p>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-3 text-sm text-slate-500">Last updated: {LEGAL_LAST_UPDATED}</p>
        <p className="mt-8 text-lg leading-relaxed text-slate-600">{intro}</p>
        <div className="mt-10 space-y-10 text-[15px] leading-relaxed text-slate-700">{children}</div>
      </main>
      <LandingFooter />
    </div>
  );
}

export function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-bold tracking-tight text-slate-900 mb-3">{heading}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc pl-5 space-y-1.5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
