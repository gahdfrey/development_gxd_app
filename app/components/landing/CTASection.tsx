import Reveal from "./Reveal";

export default function CTASection() {
    return (
        <section id="pricing" className="py-24 lg:py-32 scroll-mt-16">
            <div className="max-w-7xl mx-auto px-6 lg:px-8">
                <Reveal>
                    <div className="relative overflow-hidden rounded-[2rem] bg-slate-950 px-8 py-20 lg:px-20 lg:py-28 text-center">
                        {/* Background accents */}
                        <div
                            className="absolute inset-0 bg-[linear-gradient(to_right,rgba(148,163,184,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.07)_1px,transparent_1px)] bg-[size:48px_48px]"
                            aria-hidden
                        />
                        <div className="absolute -top-40 left-1/2 -translate-x-1/2 h-[360px] w-[720px] rounded-full bg-blue-600/30 blur-3xl" aria-hidden />

                        <div className="relative max-w-2xl mx-auto">
                            <h2 className="text-4xl lg:text-5xl font-bold tracking-tight text-white leading-tight">
                                Free to start. Priced in naira.
                            </h2>
                            <p className="mt-6 text-lg leading-relaxed text-slate-400">
                                Create your facility&apos;s workspace for free. For ongoing use, pricing
                                depends on your facility&apos;s size and the modules you need. Talk to us
                                for a quote.
                            </p>
                            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
                                <a
                                    href="#contact"
                                    className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-white/20 bg-white/5 px-7 py-3.5 text-[15px] font-semibold text-white hover:bg-white/10 transition-colors"
                                >
                                    Get a quote
                                </a>
                                <a
                                    href="/signup"
                                    className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl bg-blue-600 px-7 py-3.5 text-[15px] font-semibold text-white hover:bg-blue-500 transition-colors"
                                >
                                    Start free
                                </a>
                            </div>
                        </div>
                    </div>
                </Reveal>
            </div>
        </section>
    );
}
