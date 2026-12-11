import {
    Activity,
    FileCheck2,
    FlaskConical,
    LucideIcon,
    Network,
    ShieldCheck,
    Sparkles,
} from "lucide-react";
import Reveal from "./Reveal";

interface Feature {
    icon: LucideIcon;
    title: string;
    desc: string;
}

const features: Feature[] = [
    {
        icon: Network,
        title: "Interoperability",
        desc: "Patient records export as FHIR R4, the standard Nigeria's national health information exchange is being built on.",
    },
    {
        icon: Sparkles,
        title: "Dashboards",
        desc: "See patient volume, revenue, outstanding bills and claims at a glance, by day, week or month.",
    },
    {
        icon: FileCheck2,
        title: "HMO Billing & Claims",
        desc: "HMO price lists, authorization codes and claims tracked from consultation to payment, alongside cash, POS and transfer at the desk.",
    },
    {
        icon: FlaskConical,
        title: "Lab & Radiology",
        desc: "Requests flow straight from the consultation to the lab or imaging team, with results uploaded back to the patient record.",
    },
    {
        icon: ShieldCheck,
        title: "Access Control & Audit",
        desc: "Role-based access for every staff type, and an audit trail of who viewed or changed each record, all over HTTPS.",
    },
    {
        icon: Activity,
        title: "Clinical Workflows",
        desc: "ICD-11 diagnosis coding, admissions with wards and beds, vaccination schedules and pharmacy dispensing in one flow.",
    },
];

export default function FeaturesGrid() {
    return (
        <section id="features" className="py-24 lg:py-32 scroll-mt-16">
            <div className="max-w-7xl mx-auto px-6 lg:px-8">
                <Reveal className="max-w-2xl mx-auto text-center mb-16">
                    <p className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-600 mb-4">
                        Core capabilities
                    </p>
                    <h2 className="text-4xl lg:text-[2.75rem] font-bold tracking-tight text-slate-900 leading-tight">
                        Everything your practice needs, nothing it doesn&apos;t
                    </h2>
                    <p className="mt-5 text-lg text-slate-600 leading-relaxed">
                        Built to reduce clinician burnout and improve patient outcomes through
                        intelligent automation and intuitive design.
                    </p>
                </Reveal>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {features.map((feature, idx) => (
                        <Reveal key={feature.title} delay={(idx % 3) * 0.08}>
                            <div className="group h-full rounded-2xl border border-slate-200/80 bg-white p-8 transition-all duration-300 hover:border-blue-200 hover:shadow-[0_16px_48px_-16px_rgba(37,99,235,0.18)] hover:-translate-y-1">
                                <div className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 transition-colors duration-300 group-hover:bg-blue-600 group-hover:text-white group-hover:ring-blue-600">
                                    <feature.icon className="h-5.5 w-5.5" strokeWidth={1.75} />
                                </div>
                                <h3 className="text-lg font-bold tracking-tight text-slate-900 mb-2.5">
                                    {feature.title}
                                </h3>
                                <p className="text-[15px] leading-relaxed text-slate-600">{feature.desc}</p>
                            </div>
                        </Reveal>
                    ))}
                </div>
            </div>
        </section>
    );
}
