import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { MangaCoverStage3D } from "@/components/MangaCoverStage3D";
import { ShipActionMotion } from "@/components/ShipActionMotion";
import { HomeQuickAsk, HomeCliSnippet } from "@/components/HomeQuickAsk";
import { AssistantChartArt, LabPrismArt } from "@/components/EditorialPlates";
import {
  StitchedBookProp,
  WhaleCharmProp,
  CrossedToolsProp,
  StitchedRule,
} from "@/components/MangaProps";
import { IconArrowRight, IconDoc } from "@/components/Icons";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col relative overflow-x-clip">
      <SiteHeader active="home" />

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 pt-8 sm:pt-12 pb-14 space-y-12 relative">
        {/* Manga-Cover Hero: tall condensed stacked title + floating stitched props + 3D Ambassador cover */}
        <section className="page-settle stagger-1 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center relative">
          {/* Decorative background oversized stitched tome (desktop, subtle layer behind text) */}
          <StitchedBookProp className="hidden lg:block pointer-events-none select-none w-44 absolute -left-16 -top-8 opacity-[0.14] -z-10" />

          <div className="lg:col-span-6 space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="manga-tag inline-flex items-center gap-2 font-mono-data text-[11px] font-bold uppercase tracking-[0.12em] px-2.5 py-1 rounded-md"
                style={{ backgroundColor: "var(--surface)", color: "var(--data-teal-text)" }}
              >
                01 · Not a logistics product
              </span>
              <WhaleCharmProp className="w-9 h-10 -my-3 hidden sm:block" />
            </div>

            <h1
              className="font-display text-6xl sm:text-[84px] uppercase leading-[0.88] tracking-[0.005em]"
              style={{ color: "var(--fg)" }}
            >
              <span className="block">Shipment</span>
              <span className="block" style={{ color: "var(--data-teal-bar)" }}>
                AI.
              </span>
            </h1>

            <p className="text-base sm:text-[17px] leading-relaxed max-w-md" style={{ color: "var(--fg-muted)" }}>
              From-scratch{" "}
              <a
                href="https://github.com/karpathy/nanochat"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 font-medium"
                style={{ color: "var(--action-text)" }}
              >
                nanochat
              </a>{" "}
              glass-box model, live web search, exact math, and terminal CLI.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href="/assistant"
                className="manga-btn inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full text-sm font-semibold"
                style={{ backgroundColor: "var(--action)", color: "var(--action-fg)" }}
              >
                <span>Open Assistant</span>
                <IconArrowRight size={15} />
              </Link>
              <Link
                href="/chat"
                className="manga-btn inline-flex items-center justify-center px-5 py-2.5 rounded-full text-sm font-semibold"
                style={{ color: "var(--fg)", backgroundColor: "var(--surface)" }}
              >
                Open Lab
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 flex lg:justify-end relative">
            {/* Playful ink crossed-tools charm pinned off top-right corner of cover */}
            <CrossedToolsProp className="w-16 h-16 absolute -top-5 -right-2 sm:right-2 z-20 pointer-events-none select-none rotate-12" />
            {/* Dangling mini whale charm pinned off lower-left edge */}
            <WhaleCharmProp className="w-14 h-16 absolute -bottom-6 -left-3 sm:left-4 z-20 pointer-events-none select-none -rotate-12 hidden sm:block" />
            <MangaCoverStage3D className="w-full max-w-[440px] h-[420px] sm:h-[490px]" />
          </div>
        </section>

        {/* Seasonal quick-ask bar (auto-adapts to current season!) */}
        <section className="page-settle stagger-2">
          <HomeQuickAsk />
        </section>

        <StitchedRule label="SHOWCASE REEL" />

        {/* Full-width 5-shot manga commercial ad reel */}
        <section className="page-settle stagger-2">
          <ShipActionMotion className="w-full h-[260px] sm:h-[340px] lg:h-[390px] rounded-2xl border-2 manga-shadow" />
        </section>

        <StitchedRule label="MODES" />

        {/* Two bold manga-ink visual mode cards */}
        <section className="page-settle stagger-3 grid grid-cols-1 md:grid-cols-2 gap-6">
          <Link
            href="/assistant"
            className="group rounded-2xl border-2 overflow-hidden flex flex-col manga-shadow transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5"
            style={{ borderColor: "var(--ink-frame)", backgroundColor: "var(--surface)" }}
          >
            <div
              className="aspect-[21/11] w-full overflow-hidden border-b-2"
              style={{ borderColor: "var(--ink-frame)" }}
            >
              <AssistantChartArt />
            </div>
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0">
                <h2 className="font-display text-2xl uppercase tracking-[0.02em]" style={{ color: "var(--fg)" }}>
                  Assistant
                </h2>
                <p className="text-sm truncate" style={{ color: "var(--fg-muted)" }}>
                  Web search, math, chemistry, and code.
                </p>
              </div>
              <span
                className="w-9 h-9 rounded-full border-2 inline-flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                style={{ borderColor: "var(--ink-frame)", color: "var(--action-text)", backgroundColor: "var(--bg)" }}
              >
                <IconArrowRight size={15} />
              </span>
            </div>
          </Link>

          <Link
            href="/chat"
            className="group rounded-2xl border-2 overflow-hidden flex flex-col manga-shadow transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5"
            style={{ borderColor: "var(--ink-frame)", backgroundColor: "var(--surface)" }}
          >
            <div
              className="aspect-[21/11] w-full overflow-hidden border-b-2"
              style={{ borderColor: "var(--ink-frame)" }}
            >
              <LabPrismArt />
            </div>
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0">
                <h2 className="font-display text-2xl uppercase tracking-[0.02em]" style={{ color: "var(--fg)" }}>
                  Lab
                </h2>
                <p className="text-sm truncate" style={{ color: "var(--fg-muted)" }}>
                  Inspect token probabilities and branch replies.
                </p>
              </div>
              <span
                className="w-9 h-9 rounded-full border-2 inline-flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                style={{ borderColor: "var(--ink-frame)", color: "var(--data-purple-text)", backgroundColor: "var(--bg)" }}
              >
                <IconArrowRight size={15} />
              </span>
            </div>
          </Link>
        </section>

        {/* Copyable CLI install strip + compact Model Card link */}
        <section className="page-settle stagger-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-8">
            <HomeCliSnippet />
          </div>
          <Link
            href="/model-card"
            className="lg:col-span-4 group rounded-2xl border-2 p-5 sm:p-6 flex flex-col justify-between gap-4 manga-shadow transition-transform duration-150 hover:-translate-y-0.5"
            style={{ borderColor: "var(--ink-frame)", backgroundColor: "var(--surface)" }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IconDoc size={16} />
                <h2 className="font-display text-xl uppercase tracking-[0.02em]" style={{ color: "var(--fg)" }}>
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
