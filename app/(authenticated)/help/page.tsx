import Link from "next/link";

const contacts = [
  { label: "WhatsApp", value: "+234 905 669 9774", href: "https://wa.me/2349056699774" },
  { label: "Phone", value: "+234 905 669 9774", href: "tel:+2349056699774" },
  { label: "Email", value: "info@carevault.com.ng", href: "mailto:info@carevault.com.ng" },
];

const faqs: { q: string; a: React.ReactNode }[] = [
  {
    q: "I forgot my password.",
    a: <>Use <strong>Forgot password?</strong> on the sign-in page to get a reset link by email, or ask your facility administrator to set a new one from <strong>Users</strong>.</>,
  },
  {
    q: "I lost the phone with my authenticator app.",
    a: "Contact CareVault support. We'll confirm who you are and reset two-step sign-in so you can set it up on a new phone.",
  },
  {
    q: "I can't see a page or button a colleague can see.",
    a: <>What you can see depends on your role. Ask your administrator to check your role&apos;s permissions under <strong>Roles</strong>.</>,
  },
  {
    q: "A patient wants a copy of their records, or wants them corrected or deleted.",
    a: <>Record the request under <strong>Data Requests</strong>. It keeps track of the request and its deadline under Nigeria&apos;s data-protection law.</>,
  },
  {
    q: "How do I add an HMO and its prices?",
    a: <>Go to <strong>Setup → HMO</strong> to add the HMO, then create its price list under <strong>Finance → Price Lists</strong>.</>,
  },
];

export default function HelpPage() {
  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Help</h1>

      <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-gray-900 mb-1">Talk to CareVault support</h2>
        <p className="text-sm text-gray-600 mb-4">
          For problems with the app. For questions about a patient or your facility&apos;s processes, ask your administrator.
        </p>
        <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {contacts.map((c) => (
            <li key={c.label}>
              <a href={c.href} className="block rounded-lg border border-gray-200 p-3 hover:border-blue-300 hover:bg-blue-50">
                <span className="block text-xs text-gray-500">{c.label}</span>
                <span className="block text-sm font-semibold text-gray-900">{c.value}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Common questions</h2>
        <div className="divide-y divide-gray-100">
          {faqs.map((f) => (
            <details key={f.q} className="group py-3">
              <summary className="cursor-pointer list-none text-sm font-medium text-gray-900 flex justify-between gap-4">
                {f.q}
                <span className="text-gray-400 group-open:rotate-45 transition-transform">+</span>
              </summary>
              <p className="mt-2 text-sm text-gray-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <p className="text-xs text-gray-500">
        See also our <Link href="/security" className="underline">Security</Link> and{" "}
        <Link href="/privacy" className="underline">Privacy</Link> pages.
      </p>
    </div>
  );
}
