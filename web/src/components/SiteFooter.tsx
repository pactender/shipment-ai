export function SiteFooter() {
  return (
    <footer
      className="border-t py-6 px-4 text-xs mt-12"
      style={{ borderColor: "var(--rule)", color: "var(--fg-muted)" }}
    >
      <div className="mx-auto max-w-5xl flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
        <span>Shipment AI — not a logistics product. Model output is rendered as plain escaped text.</span>
        <span>
          Training pipeline:{" "}
          <a
            href="https://github.com/karpathy/nanochat"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
            style={{ color: "var(--action-text)" }}
          >
            karpathy/nanochat
          </a>{" "}
          (MIT)
        </span>
      </div>
    </footer>
  );
}
