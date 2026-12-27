import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ShipActionMotion } from "@/components/ShipActionMotion";
import { InteractiveDemoReel } from "@/components/InteractiveDemoReel";

const INDEX_ITEMS = [
  {
    href: "/assistant",
    name: "Assistant",
    tag: "Web · Math · Code",
    accent: "var(--data-teal-text)",
    body: "Search the web with HTTPS links, solve math and chemistry, ask coding questions, or attach files and links on the self-hosted backend.",
  },
  {
    href: "/chat",
    name: "Lab",
    tag: "nanochat weights",
    accent: "var(--data-purple-text)",
    body: "Run our own small language model trained from scratch. Click any token to inspect top-5 probabilities, entropy, and branch the reply.",
  },
  {
    href: "/cli",
    name: "CLI",
    tag: "Windows · macOS · Linux",
    accent: "var(--data-teal-text)",
    body: "Use Shipment AI straight from your terminal with interactive chat and one-shot commands.",
  },
  {
    href: "/model-card",
    name: "Model Card",
    tag: "Weights · Logs · Licenses",
    accent: "var(--fg-muted)",
    body: "Checkpoint hash, parameter count, validation loss, dataset licenses, and known limits.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col relative">
      <SiteHeader active="home" />

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 pt-10 sm:pt-16 pb-8 space-y-14">
        {/* Direct human hero paired with fast-paced 2D ship action reel */}
        <section className="page-settle stagger-1 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-5">
            <p className="font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
              Not a logistics product.
            </p>

            <h1
              className="text-4xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.04]"
              style={{ color: "var(--fg)" }}
            >
              A language model you can open up.
            </h1>

            <p className="text-[15px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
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
              (MIT), alongside an assistant for web search, math, chemistry, and code.
            </p>

            <div className="flex flex-wrap items-center gap-5 pt-1">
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

        {/* Interactive walkthrough */}
        <section className="page-settle stagger-2">
          <InteractiveDemoReel />
        </section>

        {/* Clean index */}
        <section className="page-settle stagger-3 border-t" style={{ borderColor: "var(--rule-strong)" }}>
          {INDEX_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="index-row block border-b py-5 px-2 -mx-2"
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
              Lab Mode runs a small local checkpoint (<span className="font-mono-data text-xs">shipment-tiny-d4</span>, 36.7M params), so replies are rough until a larger cloud run is trained.
            </li>
            <li>
              Assistant Mode uses web search (Tavily or free HTTPS feeds), free-tier Cloudflare Workers AI, and exact math/chemistry checks; you can also bring your own API key in Settings.
            </li>
            <li>
              Model output is escaped before rendering, and host machine details are kept hidden.
            </li>
          </ul>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
