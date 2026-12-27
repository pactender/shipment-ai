import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { ShipmentMark } from "./ShipmentBrand";

export function SiteHeader({
  active,
  fluid = false,
}: {
  active: "home" | "chat" | "assistant" | "cli" | "model-card";
  fluid?: boolean;
}) {
  const auxCls = (tab: string) =>
    `nav-link font-mono-data text-[11px] uppercase tracking-wider ${
      active === tab ? "nav-link-active font-semibold" : "font-normal"
    }`;

  return (
    <header
      className="w-full h-12 border-b sticky top-0 z-30 flex items-center"
      style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)" }}
    >
      <div
        className={`mx-auto w-full px-4 flex items-center justify-between gap-3 ${
          fluid ? "max-w-[1600px]" : "max-w-5xl"
        }`}
      >
        <div className="flex items-center gap-4 min-w-0 shrink">
          <Link href="/" className="flex items-center gap-2 min-w-0 shrink press-btn">
            <span className="logo-plate inline-flex items-center justify-center p-0.5 shrink-0">
              <ShipmentMark size={22} className="block" />
            </span>
            <span className="font-semibold tracking-[-0.02em] text-[13px] truncate" style={{ color: "var(--fg)" }}>
              Shipment AI
            </span>
          </Link>

          {/* Architectural dual-mode switch */}
          <div
            role="navigation"
            aria-label="Mode"
            className="hidden sm:inline-flex items-center border"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)" }}
          >
            <Link
              href="/assistant"
              className="px-2.5 py-1 font-mono-data text-[10px] uppercase tracking-wider transition-colors"
              style={{
                backgroundColor: active === "assistant" ? "var(--fg)" : "transparent",
                color: active === "assistant" ? "var(--bg)" : "var(--fg-muted)",
              }}
            >
              Assistant
            </Link>
            <Link
              href="/chat"
              className="px-2.5 py-1 font-mono-data text-[10px] uppercase tracking-wider border-l transition-colors"
              style={{
                borderColor: "var(--rule)",
                backgroundColor: active === "chat" ? "var(--fg)" : "transparent",
                color: active === "chat" ? "var(--bg)" : "var(--fg-muted)",
              }}
            >
              Lab
            </Link>
          </div>
        </div>

        <nav aria-label="Primary" className="flex items-center gap-3.5 sm:gap-5 shrink-0">
          <Link href="/assistant" className={`sm:hidden ${auxCls("assistant")}`} style={{ color: "var(--action-text)" }}>
            Asst
          </Link>
          <Link href="/chat" className={`sm:hidden ${auxCls("chat")}`} style={{ color: "var(--action-text)" }}>
            Lab
          </Link>
          <Link href="/cli" className={auxCls("cli")} style={{ color: "var(--fg-muted)" }}>
            CLI
          </Link>
          <Link href="/model-card" className={auxCls("model-card")} style={{ color: "var(--fg-muted)" }}>
            Model
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
