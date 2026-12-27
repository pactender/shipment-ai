export function SiteFooter() {
  return (
    <footer
      className="border-t py-6 px-4 text-xs mt-12"
      style={{ borderColor: "var(--rule)", color: "var(--fg-muted)" }}
    >
      <div className="mx-auto max-w-5xl flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <span>Shipment AI — not a logistics product.</span>
        <div className="flex flex-wrap items-center gap-4">
          <a
            href="mailto:biometrich938@gmail.com"
            className="hover:underline underline-offset-2"
            style={{ color: "var(--fg-muted)" }}
          >
            biometrich938@gmail.com
          </a>
          <a
            href="https://github.com/pactender/shipment-ai"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline underline-offset-2"
            style={{ color: "var(--fg-muted)" }}
          >
            GitHub
          </a>
          <a
            href="https://github.com/karpathy/nanochat"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline underline-offset-2"
            style={{ color: "var(--fg-muted)" }}
          >
            nanochat
          </a>
        </div>
      </div>
    </footer>
  );
}
