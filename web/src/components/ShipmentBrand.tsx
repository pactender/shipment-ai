/**
 * Razor-sharp inline vector brand marks (zero rasterization, crisp at any zoom or DPR).
 * Wordmark renders with the real self-hosted Space Grotesk & JetBrains Mono webfonts.
 */

export function ShipmentMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      shapeRendering="geometricPrecision"
      role="img"
      aria-label="Shipment AI"
      className={className}
    >
      {/* Minimal geometric origami prow & branching probability sails */}
      <polygon points="32,7 32,41 13,41" fill="#3bb0c4" />
      <polygon points="35,15 52,41 35,41" fill="#8a3db8" />
      <polygon points="8,45 56,45 47,55 17,55" fill="#24235a" />
      <line x1="12" y1="59" x2="52" y2="59" stroke="#24235a" strokeWidth="2.5" strokeLinecap="square" />
      <rect x="30.5" y="7" width="3" height="36" fill="#24235a" />
      <circle cx="32" cy="7" r="2.75" fill="#3bb0c4" />
    </svg>
  );
}

export function ShipmentLogoPlate() {
  return (
    <div className="logo-plate px-8 py-6 flex flex-col items-center justify-center gap-3 w-full max-w-[280px] select-none">
      <ShipmentMark size={104} className="block" />
      <div className="w-full max-w-[168px] h-px" style={{ backgroundColor: "#24235a" }} />
      <div className="flex flex-col items-center gap-0.5 leading-none">
        <span
          className="text-[24px] font-bold tracking-[-0.03em]"
          style={{ color: "#171426", fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}
        >
          SHIPMENT <span style={{ color: "#2d63c4" }}>AI</span>
        </span>
        <span
          className="font-mono-data text-[9px] font-medium uppercase tracking-[0.2em]"
          style={{ color: "#524e63" }}
        >
          Glass Box · Assistant
        </span>
      </div>
    </div>
  );
}
