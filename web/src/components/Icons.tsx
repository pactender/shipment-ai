/**
 * Bespoke Shipment AI Icon Set — "Ink & Chartroom"
 * Uniform 1.55px rounded-cap strokes, gentle nautical drafting geometry,
 * crafted to harmonize with ShipActionMotion.tsx. Zero external icon packs.
 */

interface IconProps {
  size?: number;
  className?: string;
}

const p = (size: number, className = "") => ({
  width: size,
  height: size,
  viewBox: "0 0 20 20",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.55,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  className,
});

export function IconArrowUp({ size = 16, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M10 15.5V4.5" />
      <path d="M5.5 9L10 4.5 14.5 9" />
    </svg>
  );
}

export function IconArrowRight({ size = 14, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M4 10h11.5" />
      <path d="M11 5.5L15.5 10 11 14.5" />
    </svg>
  );
}

export function IconPlus({ size = 16, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M10 4.2v11.6M4.2 10h11.6" />
    </svg>
  );
}

export function IconClose({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M5.2 5.2l9.6 9.6M14.8 5.2l-9.6 9.6" />
    </svg>
  );
}

/** Compass-meridian globe for web search */
export function IconGlobe({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <circle cx="10" cy="10" r="6.8" />
      <path d="M3.4 10h13.2" />
      <path d="M10 3.2c2.1 2 2.1 11.6 0 13.6M10 3.2c-2.1 2-2.1 11.6 0 13.6" />
    </svg>
  );
}

/** Divider arc / sigma for exact math & chemistry */
export function IconSigma({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M14.5 4.2H6l5.2 5.8L6 15.8h8.5" />
    </svg>
  );
}

/** Drafting cleat / paperclip for attachments */
export function IconClip({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M14 9.6l-5.3 5.3a3.1 3.1 0 01-4.4-4.4l6.2-6.2a2.1 2.1 0 013 3l-6 6a1.1 1.1 0 01-1.6-1.6l5-5" />
    </svg>
  );
}

export function IconCopy({ size = 14, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <rect x="7" y="7" width="9" height="9" rx="2" />
      <path d="M4.5 12.8V5.5A1.5 1.5 0 016 4h7.3" />
    </svg>
  );
}

export function IconCheck({ size = 14, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M4.2 10.6l3.6 3.6 8-8.2" />
    </svg>
  );
}

export function IconDownload({ size = 14, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M10 3.8v8.4M6.2 8.8L10 12.6l3.8-3.8" />
      <path d="M4 15.8h12" />
    </svg>
  );
}

export function IconSliders({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
      <circle cx="7" cy="6" r="1.5" fill="var(--bg)" />
      <circle cx="13" cy="10" r="1.5" fill="var(--bg)" />
      <circle cx="8.5" cy="14" r="1.5" fill="var(--bg)" />
    </svg>
  );
}

export function IconPanelLeft({ size = 16, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <rect x="2.8" y="3.5" width="14.4" height="13" rx="2.5" />
      <path d="M7.6 3.5v13" />
    </svg>
  );
}

export function IconPanelRight({ size = 16, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <rect x="2.8" y="3.5" width="14.4" height="13" rx="2.5" />
      <path d="M12.4 3.5v13" />
    </svg>
  );
}

export function IconTrash({ size = 14, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M3.8 5.8h12.4M7.5 5.8V4.2a1 1 0 011-1h3a1 1 0 011 1v1.6" />
      <path d="M5.6 5.8l.7 9.6a1.4 1.4 0 001.4 1.3h4.6a1.4 1.4 0 001.4-1.3l.7-9.6" />
    </svg>
  );
}

export function IconExternal({ size = 12, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M11.2 4h4.8v4.8M15.8 4.2L9.2 10.8" />
      <path d="M13 11.5v3a1.5 1.5 0 01-1.5 1.5h-6A1.5 1.5 0 014 14.5v-6A1.5 1.5 0 015.5 7h3" />
    </svg>
  );
}

/** Spyglass search icon */
export function IconSearch({ size = 14, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <circle cx="8.8" cy="8.8" r="5" />
      <path d="M12.6 12.6l3.4 3.4" />
    </svg>
  );
}

export function IconSun({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <circle cx="10" cy="10" r="3.4" />
      <path d="M10 2.6v1.6M10 15.8v1.6M2.6 10h1.6M15.8 10h1.6M4.8 4.8l1.1 1.1M14.1 14.1l1.1 1.1M15.2 4.8l-1.1 1.1M5.9 14.1l-1.1 1.1" />
    </svg>
  );
}

export function IconMoon({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M15.6 12.1A6.2 6.2 0 017.9 4.4a6.2 6.2 0 107.7 7.7z" />
    </svg>
  );
}

export function IconLink({ size = 14, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M8 12l4-4" />
      <path d="M7.2 13.8l-1.4 1.4a2.6 2.6 0 01-3.7-3.7l1.4-1.4M12.8 6.2l1.4-1.4a2.6 2.6 0 013.7 3.7l-1.4 1.4" />
    </svg>
  );
}

/** Stacked logbook / folio for sources */
export function IconSources({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M4 5.5a2 2 0 012-2h8.2v12.8H6a2 2 0 00-2 2V5.5z" />
      <path d="M4 16.3a2 2 0 012-2h8.2" />
      <path d="M7.6 7.5h4" />
    </svg>
  );
}

/** Sail / diamond prism for Lab mode */
export function IconLab({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M10 3L4 12.5h12L10 3z" />
      <path d="M10 3v9.5" />
      <path d="M5.5 16h9" />
    </svg>
  );
}

/** Terminal chevron for CLI */
export function IconTerminal({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <rect x="2.8" y="3.8" width="14.4" height="12.4" rx="2.5" />
      <path d="M6.2 8.2L8.6 10l-2.4 1.8M10.4 12h3.2" />
    </svg>
  );
}

/** Model spec sheet */
export function IconDoc({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <path d="M5.2 3.2h6.6l3 3v9.6a1.4 1.4 0 01-1.4 1.4H5.2a1.4 1.4 0 01-1.4-1.4V4.6a1.4 1.4 0 011.4-1.4z" />
      <path d="M11.6 3.2v3.2h3.2M7.2 10h5.6M7.2 13h3.6" />
    </svg>
  );
}

/** Compass needle emblem */
export function IconCompass({ size = 15, className }: IconProps) {
  return (
    <svg {...p(size, className)}>
      <circle cx="10" cy="10" r="6.8" />
      <path d="M12.8 7.2l-1.7 4-4 1.6 1.7-4 4-1.6z" />
    </svg>
  );
}

/** Living bespoke geometric twin-sail emblem (matches ShipActionMotion.tsx!) */
export function ShipmentSailEmblem({ size = 38, className = "" }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      shapeRendering="geometricPrecision"
      role="img"
      aria-label="Shipment AI"
      className={className}
    >
      {/* Gently swaying sails matching the hero reel */}
      <g className="sail-sway">
        <path
          d="M23 6 Q34 17 34 30 L23 30 Z"
          fill="#3bb0c4"
          stroke="var(--fg)"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M21 12 Q12 20 12 30 L21 30 Z"
          fill="#8a3db8"
          stroke="var(--fg)"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path d="M22 6V32" stroke="var(--fg)" strokeWidth="2.1" strokeLinecap="round" />
        {/* Tiny fluttering pennant */}
        <path
          d="M22 6 Q17 5 14 7.5 L16 9 Q19 7.8 22 8.5 Z"
          fill="#3bb0c4"
          stroke="var(--fg)"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </g>
      {/* Sweeping hull */}
      <path
        d="M7 33 H41 L35.5 40.5 H12.5 Z"
        fill="#24235a"
        stroke="var(--fg)"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Crisp waterline swell */}
      <path
        d="M9 44 Q16.5 41.5 24 44 T39 44"
        fill="none"
        stroke="#3bb0c4"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
