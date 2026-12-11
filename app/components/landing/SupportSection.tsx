import { ArrowRight, CheckCircle2, Mail, MessageCircle, Phone } from "lucide-react";
import Reveal from "./Reveal";

const supportPoints = [
    "Help setting up your facility, staff roles and HMO price lists",
    "Training for each team: front desk, clinicians, lab, pharmacy and finance",
    "Help bringing in your existing patient records",
    "A Lagos-based team you can reach on WhatsApp, phone or email",
];

const contacts = [
    { icon: MessageCircle, label: "WhatsApp", value: "+234 905 669 9774", href: "https://wa.me/2349056699774" },
    { icon: Phone, label: "Phone", value: "+234 905 669 9774", href: "tel:+2349056699774" },
    { icon: Mail, label: "Email", value: "info@carevault.com.ng", href: "mailto:info@carevault.com.ng" },
];

export default function SupportSection() {
    return (
        <section id="support" className="py-24 lg:py-32 scroll-mt-16">
            <div className="max-w-7xl mx-auto px-6 lg:px-8">
                <div className="grid lg:grid-cols-2 gap-16 lg:gap-20 items-center">
                    <Reveal>
                        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-600 mb-4">
                            Support
                        </p>
                        <h2 className="text-4xl lg:text-[2.75rem] font-bold tracking-tight text-slate-900 leading-tight">
                            A partner, not just a platform
                        </h2>
                        <p className="mt-5 text-lg text-slate-600 leading-relaxed">
                            We work with your team through setup and go-live, and stay reachable
                            afterwards when something needs fixing.
                        </p>

                        <ul className="mt-9 space-y-4">
                            {supportPoints.map((point) => (
                                <li key={point} className="flex items-start gap-3.5">
                                    <CheckCircle2 className="mt-0.5 h-5.5 w-5.5 shrink-0 text-blue-600" strokeWidth={1.75} />
                                    <span className="text-[15px] leading-relaxed text-slate-700">{point}</span>
                                </li>
                            ))}
                        </ul>

                        <a
                            href="#contact"
                            className="group mt-10 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-[15px] font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-50 transition-colors"
                        >
                            Talk to our team
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        </a>
                    </Reveal>

                    <Reveal delay={0.12}>
                        <div className="rounded-3xl border border-slate-200/80 bg-slate-50 p-9 lg:p-12">
                            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500 mb-6">
                                Talk to a real person
                            </p>
                            <ul className="space-y-5">
                                {contacts.map((c) => (
                                    <li key={c.label}>
                                        <a href={c.href} className="flex items-center gap-4 group">
                                            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
                                                <c.icon className="h-5 w-5" strokeWidth={1.75} />
                                            </span>
                                            <span>
                                                <span className="block text-sm text-slate-500">{c.label}</span>
                                                <span className="block font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">{c.value}</span>
                                            </span>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </Reveal>
                </div>
            </div>
        </section>
    );
}
