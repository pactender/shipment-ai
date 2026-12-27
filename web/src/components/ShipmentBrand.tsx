/**
 * Razor-sharp manga-inked crest brand mark (crisp at every zoom or DPR).
 * Bold ink outlines, stitched sail seam details, whipping pennant, and sweeping hull.
 * Wordmark renders with real Space Grotesk & JetBrains Mono webfonts.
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
      {/* Subtle tilted ink emblem ring */}
      <circle cx="32" cy="32" r="29" fill="#f6f3ea" stroke="#171426" strokeWidth="2.8" />
      <circle cx="32" cy="32" r="24.5" fill="none" stroke="#24235a" strokeWidth="1.2" strokeDasharray="3 4" />

      {/* Whipping top pennant */}
      <path
        d="M32 10 Q24 9 19 12.5 L22.5 14.5 Q27 12.5 32 13.5 Z"
        fill="#3bb0c4"
        stroke="#171426"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Swept billowing sails with bold ink outlines & stitched ticks */}
      <path
        d="M33 12 Q47 23 47 40 L33 40 Z"
        fill="#3bb0c4"
        stroke="#171426"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M36 28 L44 27 M36 34 L45 33" stroke="#171426" strokeWidth="1.2" strokeDasharray="2 2" strokeLinecap="round" />

      <path
        d="M30 18 Q18 27 18 40 L30 40 Z"
        fill="#8a3db8"
        stroke="#171426"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M21 34 L27 33" stroke="#f6f3ea" strokeWidth="1.2" strokeDasharray="2 2" strokeLinecap="round" />

      {/* Crisp central mast */}
      <path d="M31.5 10 V43" stroke="#171426" strokeWidth="2.6" strokeLinecap="round" />

      {/* Sharp faceted hull with offset ink stripe */}
      <path
        d="M11 43 H53 L46.5 51.5 H17.5 Z"
        fill="#24235a"
        stroke="#171426"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <path d="M16 47 H48" stroke="#3bb0c4" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function ShipmentLogoPlate() {
  return (
    <div className="logo-plate px-7 py-6 flex flex-col items-center justify-center gap-3 w-full max-w-[260px] select-none border-2" style={{ borderColor: "#171426" }}>
      <ShipmentMark size={104} className="block" />
      <div className="w-full max-w-[168px] h-[2px]" style={{ backgroundColor: "#171426" }} />
      <span
        className="text-[24px] font-bold tracking-[-0.04em] leading-none"
        style={{ color: "#171426", fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}
      >
        SHIPMENT <span style={{ color: "#2d63c4" }}>AI</span>
      </span>
    </div>
  );
}
