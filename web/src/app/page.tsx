import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ShipActionMotion } from "@/components/ShipActionMotion";
import { HomeQuickAsk, HomeCliSnippet } from "@/components/HomeQuickAsk";
import { AssistantChartArt, LabPrismArt } from "@/components/EditorialPlates";
import { IconArrowRight, IconDoc } from "@/components/Icons";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col relative">
      <SiteHeader active="home" />

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 pt-10 sm:pt-14 pb-12 space-y-12">
        {/* Hero with untouched fast-paced 2D ship action reel */}
        <section className="page-settle stagger-1 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
              Not a logistics product.
            </p>

            <h1
              className="text-4xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.04]"
              style={{ color: "var(--fg)" }}
            >
              A language model you can open up.
            </h1>

            <p className="text-[15px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
              From-scratch{" "}
              <a
                href="https://github.com/karpathy/nanochat"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4"
                style={{ color: "var(--action-text)" }}
              >
                karpathy/nanochat
              </a>{" "}
              model paired with web search, math, and code.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/assistant"
                className="press-btn inline-flex items-center justify-center px-5 py-2.5 rounded-full text-sm font-medium"
                style={{ backgroundColor: "var(--action)", color: "var(--action-fg)" }}
              >
                Open Assistant
              </Link>
              <Link
                href="/chat"
                className="press-btn inline-flex items-center justify-center px-4 py-2.5 rounded-full border text-sm font-medium"
                style={{ borderColor: "var(--rule)", color: "var(--fg)", backgroundColor: "var(--surface)" }}
              >
                Open Lab
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <ShipActionMotion className="w-full h-[270px] sm:h-[340px] lg:h-[380px] rounded-2xl" />
          </div>
        </section>

        {/* Direct useful quick-ask bar (launches straight into /assistant?q=...) */}
        <section className="page-settle stagger-2">
          <HomeQuickAsk />
        </section>

        {/* Two bespoke visual mode cards (replaces boxy demo reel & text wall) */}
        <section className="page-settle stagger-3 grid grid-cols-1 md:grid-cols-2 gap-5">
          <Link
            href="/assistant"
            className="group rounded-2xl border overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
          >
            <div className="aspect-[21/11] w-full overflow-hidden border-b" style={{ borderColor: "var(--rule)" }}>
              <AssistantChartArt />
            </div>
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0">
                <h2 className="text-lg font-semibold" style={{ color: "var(--fg)" }}>
                  Assistant
                </h2>
                <p className="text-sm truncate" style={{ color: "var(--fg-muted)" }}>
                  Web search, math, chemistry, and code.
                </p>
              </div>
              <span
                className="w-9 h-9 rounded-full border inline-flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                style={{ borderColor: "var(--rule)", color: "var(--action-text)", backgroundColor: "var(--bg)" }}
              >
                <IconArrowRight size={15} />
              </span>
            </div>
          </Link>

          <Link
            href="/chat"
            className="group rounded-2xl border overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
          >
            <div className="aspect-[21/11] w-full overflow-hidden border-b" style={{ borderColor: "var(--rule)" }}>
              <LabPrismArt />
            </div>
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0">
                <h2 className="text-lg font-semibold" style={{ color: "var(--fg)" }}>
                  Glass Box Lab
                </h2>
                <p className="text-sm truncate" style={{ color: "var(--fg-muted)" }}>
                  Inspect token probabilities and branch replies.
                </p>
              </div>
              <span
                className="w-9 h-9 rounded-full border inline-flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                style={{ borderColor: "var(--rule)", color: "var(--data-purple-text)", backgroundColor: "var(--bg)" }}
              >
                <IconArrowRight size={15} />
              </span>
            </div>
          </Link>
        </section>

        {/* Useful copyable CLI install strip + compact Model Card link */}
        <section className="page-settle stagger-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-8">
            <HomeCliSnippet />
          </div>
          <Link
            href="/model-card"
            className="lg:col-span-4 group rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-4 transition-transform duration-200 hover:-translate-y-0.5"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IconDoc size={16} />
                <h2 className="text-base font-semibold" style={{ color: "var(--fg)" }}>
                  Model Card
                </h2>
              </div>
              <span style={{ color: "var(--fg-muted)" }} className="transition-transform duration-150 group-hover:translate-x-0.5">
                <IconArrowRight size={15} />
              </span>
            </div>
            <p className="font-mono-data text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
              shipment-tiny-d4 · 36.7M · MIT
            </p>
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
