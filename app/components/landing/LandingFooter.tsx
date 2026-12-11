import Link from "next/link";
import { Mail } from "lucide-react";
import { Logo } from "@/app/components/ui/Logo";

// Every link here goes somewhere real. Add social accounts back only once
// they exist.
const columns = [
    {
        heading: "Product",
        links: [
            { label: "Features", href: "/#features" },
            { label: "Why CareVault", href: "/#nigeria" },
            { label: "Pricing", href: "/#pricing" },
            { label: "Sign in", href: "/login" },
        ],
    },
    {
        heading: "Trust",
        links: [
            { label: "Security", href: "/security" },
            { label: "Privacy Policy", href: "/privacy" },
            { label: "Terms of Service", href: "/terms" },
            { label: "Cookie Policy", href: "/cookies" },
        ],
    },
    {
        heading: "Company",
        links: [
            { label: "Contact", href: "/#contact" },
            { label: "Support", href: "/#support" },
            { label: "WhatsApp", href: "https://wa.me/2349056699774" },
        ],
    },
];

export default function LandingFooter() {
    return (
        <footer className="border-t border-slate-200 bg-white">
            <div className="max-w-7xl mx-auto px-6 lg:px-8 pt-16 pb-8">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-x-8 gap-y-12 mb-16">
                    <div className="col-span-2">
                        <Logo className="h-8 w-auto mb-5" />
                        <p className="max-w-xs text-[15px] leading-relaxed text-slate-500 mb-6">
                            The EHR built for Nigerian hospitals and clinics. Lagos, Nigeria.
                        </p>
                        <a
                            href="mailto:info@carevault.com.ng"
                            aria-label="Email CareVault"
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-blue-600 hover:bg-blue-600 hover:text-white transition-colors"
                        >
                            <Mail className="h-4 w-4" strokeWidth={1.75} />
                        </a>
                    </div>

                    {columns.map((col) => (
                        <div key={col.heading}>
                            <h6 className="text-sm font-bold text-slate-900 mb-5">{col.heading}</h6>
                            <ul className="space-y-3.5">
                                {col.links.map((link) => (
                                    <li key={link.label}>
                                        <Link
                                            href={link.href}
                                            className="text-sm text-slate-500 hover:text-blue-600 transition-colors"
                                        >
                                            {link.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>

                <div className="flex flex-col md:flex-row items-center justify-between gap-4 border-t border-slate-100 pt-8">
                    <p className="text-[13px] text-slate-400">
                        © {new Date().getFullYear()} CareVault. All rights reserved.
                    </p>
                    <div className="flex gap-7 text-[13px] font-medium text-slate-500">
                        <Link className="hover:text-blue-600 transition-colors" href="/privacy">Privacy Policy</Link>
                        <Link className="hover:text-blue-600 transition-colors" href="/terms">Terms of Service</Link>
                        <Link className="hover:text-blue-600 transition-colors" href="/cookies">Cookie Policy</Link>
                    </div>
                </div>
            </div>
        </footer>
    );
}
