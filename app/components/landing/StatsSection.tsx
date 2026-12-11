import Reveal from "./Reveal";

// What the product actually does for Nigerian facilities. No traction
// figures here until they can be evidenced.
const stats = [
    { value: "HMO", label: "Billing & claims", note: "Price lists, authorization codes, claims" },
    { value: "₦", label: "Desk cashiering", note: "Cash, POS and transfer, by shift" },
    { value: "ICD-11", label: "Diagnosis coding", note: "The current WHO standard" },
    { value: "NDPA", label: "Data rights built in", note: "Consent records and data requests" },
];

export default function StatsSection() {
    return (
        <section id="nigeria" className="relative overflow-hidden bg-slate-950 scroll-mt-16">
            {/* Background accents */}
            <div
                className="absolute inset-0 bg-[linear-gradient(to_right,rgba(148,163,184,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.07)_1px,transparent_1px)] bg-[size:56px_56px]"
                aria-hidden
            />
            <div className="absolute -top-48 left-1/2 -translate-x-1/2 h-[420px] w-[820px] rounded-full bg-blue-600/20 blur-3xl" aria-hidden />

            <div className="relative max-w-7xl mx-auto px-6 lg:px-8 py-24 lg:py-32">
                <Reveal className="max-w-2xl mx-auto text-center mb-16">
                    <p className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-400 mb-4">
                        Why CareVault
                    </p>
                    <h2 className="text-4xl lg:text-[2.75rem] font-bold tracking-tight text-white leading-tight">
                        Built for how Nigerian facilities run
                    </h2>
                    <p className="mt-5 text-lg text-slate-400 leading-relaxed">
                        HMOs, mixed payment methods and Nigeria&apos;s data-protection rules are
                        part of the product, not add-ons.
                    </p>
                </Reveal>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-2xl bg-white/10 ring-1 ring-white/10 overflow-hidden">
                    {stats.map((stat, idx) => (
                        <div key={stat.label} className="bg-slate-950/90 px-8 py-10 text-center">
                            <Reveal delay={idx * 0.08}>
                                <p className="text-4xl lg:text-5xl font-bold tracking-tight text-white">
                                    {stat.value}
                                </p>
                                <p className="mt-3 text-sm font-semibold text-blue-400">{stat.label}</p>
                                <p className="mt-1 text-[13px] text-slate-500">{stat.note}</p>
                            </Reveal>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}
