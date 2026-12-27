import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { InteractiveDemoReel } from "@/components/InteractiveDemoReel";
import { ShipmentHero3D } from "@/components/ShipmentHero3D";

const INDEX_ITEMS = [
  {
    href: "/assistant",
    name: "Assistant",
    tag: "News · Math · Files",
    accent: "var(--data-teal-text)",
    body: "Live web search (Tavily & multi-source HTTPS), Cloudflare Workers AI free-tier synthesis, verified math/derivatives/molar mass checks, and BYO-key providers (OpenRouter, Gemini, Groq, DeepSeek, Qwen, NVIDIA NIM). Runs with zero user keys.",
  },
  {
    href: "/chat",
    name: "Glass Box Lab",
    tag: "nanochat weights",
    accent: "var(--data-purple-text)",
    body: "Direct inference on our own small model trained from scratch. Click any token to view top-5 probabilities, Shannon entropy, and branch replies from an alternative token. Self-hosted PyTorch backend; zero external LLMs.",
  },
  {
    href: "/cli",
    name: "Terminal CLI",
    tag: "Windows · macOS · Linux",
    accent: "var(--data-teal-text)",
    body: "Interactive REPL and one-shot commands for search, math verification, and Lab streaming. User-scope installers print SHA-256 checksums with zero telemetry.",
  },
  {
    href: "/model-card",
    name: "Model Card",
    tag: "SHA-256 · Logs · Licenses",
    accent: "var(--fg-muted)",
    body: "Active checkpoint hash, parameter count, validation loss, dataset licenses, and known limits.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col relative">
      <SiteHeader active="home" />

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 pt-12 sm:pt-20 pb-8 space-y-16">
        {/* Asymmetric hero with real-time Blender 5.3 interactive 3D vessel */}
        <section className="page-settle stagger-1 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="font-mono-data text-[11px] uppercase tracking-[0.14em]" style={{ color: "var(--data-teal-text)" }}>
              Dual-mode AI · Not a logistics product
            </p>

            <h1
              className="text-4xl sm:text-6xl font-semibold tracking-[-0.03em] leading-[1.02]"
              style={{ color: "var(--fg)" }}
            >
              A language model you can open up.
            </h1>

            <p className="text-[15.5px] leading-relaxed max-w-lg" style={{ color: "var(--fg-muted)" }}>
              Trained from scratch on{" "}
              <a
                href="https://github.com/karpathy/nanochat"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4"
                style={{ color: "var(--action-text)" }}
              >
                karpathy/nanochat
              </a>{" "}
              (MIT), paired with a 3-pane research workbench for web citations, verified math, chemistry, and local documents.
            </p>

            <div className="flex flex-wrap items-center gap-5 pt-1">
              <Link
                href="/assistant"
                className="press-btn inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium"
                style={{ backgroundColor: "var(--action)", color: "var(--action-fg)" }}
              >
                Open Workbench
              </Link>
              <Link
                href="/chat"
                className="press-btn text-sm font-medium underline underline-offset-4"
                style={{ color: "var(--action-text)" }}
              >
                Inspect Lab
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <ShipmentHero3D variant="vessel" className="w-full h-[310px] sm:h-[380px] lg:h-[420px]" />
          </div>
        </section>

        {/* Minimal interactive walkthrough */}
        <section className="page-settle stagger-2 space-y-3">
          <InteractiveDemoReel />
        </section>

        {/* Ruled index */}
        <section className="page-settle stagger-3 border-t" style={{ borderColor: "var(--rule-strong)" }}>
          {INDEX_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="index-row block border-b py-6 px-2 -mx-2"
              style={{ borderColor: "var(--rule)" }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-6 items-baseline">
                <div className="sm:col-span-3 space-y-0.5">
                  <h2 className="text-base font-semibold" style={{ color: "var(--fg)" }}>
                    {item.name}
                  </h2>
                  <p className="font-mono-data text-[11px]" style={{ color: item.accent }}>
                    {item.tag}
                  </p>
                </div>
                <p className="sm:col-span-8 text-sm leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                  {item.body}
                </p>
                <div className="sm:col-span-1 sm:text-right pt-1 sm:pt-0">
                  <span className="text-xs font-medium underline underline-offset-4" style={{ color: "var(--action-text)" }}>
                    Open
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </section>

        {/* Plain limits */}
        <section className="page-settle stagger-4 grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6">
          <h2 className="sm:col-span-3 font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
            Limits
          </h2>
          <ul className="sm:col-span-9 text-sm leading-relaxed space-y-1.5" style={{ color: "var(--fg-muted)" }}>
            <li>
              Lab Mode runs a small local checkpoint (<span className="font-mono-data text-xs">shipment-tiny-d4</span>, 36.7M params), so replies are rough until a larger cloud run is approved and trained.
            </li>
            <li>
              Assistant Mode works without user keys via Tavily/multi-source HTTPS search, free-tier Cloudflare Workers AI synthesis, and deterministic math/chemistry checks; optional BYO keys unlock additional providers.
            </li>
            <li>
              All generated output is escaped before rendering, and host machine details are hidden by default.
            </li>
          </ul>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
