import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader({ active }: { active: "home" | "chat" | "assistant" | "cli" | "model-card" }) {
  const linkCls = (tab: string) =>
    `nav-link text-xs sm:text-sm ${active === tab ? "nav-link-active font-semibold" : "font-normal"}`;

  return (
    <header
      className="w-full border-b sticky top-0 z-20"
      style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)" }}
    >
      <div className="mx-auto max-w-5xl px-4 py-3 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5 min-w-0 shrink press-btn">
          {/* Supplied mark — unaltered, always on a light surface */}
          <span className="logo-plate inline-flex items-center justify-center p-1 shrink-0">
            <img
              src="/assets/shipment-ai-mark.svg"
              alt="Shipment AI"
              width={22}
              height={22}
              className="block h-[22px] w-[22px] object-contain"
            />
          </span>
          <span className="font-semibold tracking-tight text-sm truncate" style={{ color: "var(--fg)" }}>
            Shipment AI
          </span>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-4 sm:gap-6 shrink-0">
          <Link href="/assistant" className={linkCls("assistant")} style={{ color: "var(--action-text)" }}>
            Assistant
          </Link>
          <Link href="/chat" className={linkCls("chat")} style={{ color: "var(--action-text)" }}>
            Lab
          </Link>
          <Link href="/cli" className={linkCls("cli")} style={{ color: "var(--action-text)" }}>
            CLI
          </Link>
          <Link href="/model-card" className={linkCls("model-card")} style={{ color: "var(--action-text)" }}>
            Model
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
