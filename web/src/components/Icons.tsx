/**
 * Minimal 1.5px stroke geometric icons (16x16 viewBox, zero external dependencies).
 * Keeps UI crisp and uniform instead of raw HTML checkboxes or underlined text links.
 */

interface IconProps {
  size?: number;
  className?: string;
}

const base = (size: number, className = "") => ({
  width: size,
  height: size,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.45,
  strokeLinecap: "square" as const,
  strokeLinejoin: "miter" as const,
  "aria-hidden": true,
  className,
});

export function IconArrowUp({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M8 13V3.5" />
      <path d="M4 7L8 3l4 4" />
    </svg>
  );
}

export function IconArrowRight({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M3 8h9.5" />
      <path d="M9 4.5L12.5 8 9 11.5" />
    </svg>
  );
}

export function IconPlus({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function IconClose({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
    </svg>
  );
}

export function IconGlobe({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M2.5 8h11M8 2.5c1.8 1.6 1.8 9.4 0 11M8 2.5c-1.8 1.6-1.8 9.4 0 11" />
    </svg>
  );
}

export function IconSigma({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M12 3H4.5L9 8l-4.5 5H12" />
    </svg>
  );
}

export function IconClip({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M11.5 7.5l-4.8 4.8a2.6 2.6 0 01-3.7-3.7l5.8-5.8a1.75 1.75 0 012.5 2.5L5.8 10.8a.9.9 0 01-1.3-1.3l4.6-4.6" />
    </svg>
  );
}

export function IconCopy({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="5.5" y="5.5" width="7.5" height="7.5" />
      <path d="M3 10.5V3h7.5" />
    </svg>
  );
}

export function IconCheck({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M3 8.5l3.2 3.2L13 4.5" />
    </svg>
  );
}

export function IconDownload({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M8 2.5v8M4.5 7.5L8 11l3.5-3.5M3 13.5h10" />
    </svg>
  );
}

export function IconSliders({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />
      <rect x="4.5" y="3.2" width="2.4" height="2.6" fill="currentColor" stroke="none" />
      <rect x="9.5" y="6.7" width="2.4" height="2.6" fill="currentColor" stroke="none" />
      <rect x="6" y="10.2" width="2.4" height="2.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconPanelLeft({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="2" y="2.5" width="12" height="11" />
      <path d="M6 2.5v11" />
    </svg>
  );
}

export function IconPanelRight({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="2" y="2.5" width="12" height="11" />
      <path d="M10 2.5v11" />
    </svg>
  );
}

export function IconTrash({ size = 12, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M2.5 4.5h11M6 4.5V2.8h4v1.7M4.5 4.5l.6 8.5h5.8l.6-8.5" />
    </svg>
  );
}

export function IconExternal({ size = 11, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M6.5 3.5h6v6M12.5 3.5L6.5 9.5M10.5 11v2h-7V6h2" />
    </svg>
  );
}

export function IconSearch({ size = 12, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <circle cx="7" cy="7" r="4.2" />
      <path d="M10.2 10.2l3 3" />
    </svg>
  );
}

export function IconSun({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <circle cx="8" cy="8" r="2.75" />
      <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
    </svg>
  );
}

export function IconMoon({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M12.8 9.6A5.2 5.2 0 016.4 3.2a5.2 5.2 0 106.4 6.4z" />
    </svg>
  );
}

export function IconLink({ size = 13, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M6.5 9.5l3-3M5.5 11.5l-1.2 1.2a2.2 2.2 0 01-3.1-3.1L2.4 8.4M10.5 4.5l1.2-1.2a2.2 2.2 0 013.1 3.1l-1.2 1.2" />
    </svg>
  );
}
