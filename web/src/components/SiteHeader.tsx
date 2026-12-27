import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { ShipmentMark } from "./ShipmentBrand";

export function SiteHeader({
  active,
}: {
  active: "home" | "chat" | "assistant" | "cli" | "model-card";
  fluid?: boolean;
}) {
  const auxCls = (tab: string) =>
    `nav-link text-[13px] ${active === tab ? "nav-link-active font-semibold" : "font-medium"}`;

  return (
    <header
      className="w-full h-14 border-b sticky top-0 z-30 flex items-center"
      style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)" }}
    >
      <div className="mx-auto w-full max-w-5xl px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0 shrink">
          <Link href="/" className="flex items-center gap-2.5 min-w-0 shrink press-btn">
            <span className="logo-plate inline-flex items-center justify-center p-1 shrink-0">
              <ShipmentMark size={22} className="block" />
            </span>
            <span className="font-semibold tracking-[-0.02em] text-sm truncate" style={{ color: "var(--fg)" }}>
              Shipment AI
            </span>
          </Link>

          {/* Soft pill mode switch */}
          <div
            role="navigation"
            aria-label="Mode"
            className="hidden sm:inline-flex items-center p-0.5 rounded-full border"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)" }}
          >
            <Link
              href="/assistant"
              className="px-3 py-1 rounded-full text-xs font-medium transition-colors"
              style={{
                backgroundColor: active === "assistant" ? "var(--surface-active)" : "transparent",
                color: active === "assistant" ? "var(--fg)" : "var(--fg-muted)",
              }}
            >
              Assistant
            </Link>
            <Link
              href="/chat"
              className="px-3 py-1 rounded-full text-xs font-medium transition-colors"
              style={{
                backgroundColor: active === "chat" ? "var(--surface-active)" : "transparent",
                color: active === "chat" ? "var(--fg)" : "var(--fg-muted)",
              }}
            >
              Lab
            </Link>
          </div>
        </div>

        <nav aria-label="Primary" className="flex items-center gap-4 sm:gap-5 shrink-0">
          <Link href="/assistant" className={`sm:hidden ${auxCls("assistant")}`} style={{ color: "var(--action-text)" }}>
            Assistant
          </Link>
          <Link href="/chat" className={`sm:hidden ${auxCls("chat")}`} style={{ color: "var(--action-text)" }}>
            Lab
          </Link>
          <Link href="/cli" className={auxCls("cli")} style={{ color: active === "cli" ? "var(--fg)" : "var(--fg-muted)" }}>
            CLI
          </Link>
          <Link
            href="/model-card"
            className={auxCls("model-card")}
            style={{ color: active === "model-card" ? "var(--fg)" : "var(--fg-muted)" }}
          >
            Model
          </Link>
          <ThemeToggle compact />
        </nav>
      </div>
    </header>
  );
}
