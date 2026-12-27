/**
 * Original hand-inked manga-cover background props & maritime charms.
 * Inspired by tactile stitched tankobon cover art (strictly original geometry,
 * zero copyrighted assets, strict Shipment AI palette: ink, paper, navy, blue,
 * purple, teal — zero amber).
 */

/** Oversized tilted stitched hardcover tome icon/prop */
export function StitchedBookProp({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 140"
      className={className}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      <g transform="rotate(-14 90 70)">
        {/* Back cover & cream page block */}
        <rect x="26" y="22" width="128" height="96" rx="6" fill="#171426" stroke="#171426" strokeWidth="4" />
        <path d="M26 108 L150 108 L150 116 L32 116 Z" fill="#f6f3ea" stroke="#171426" strokeWidth="2.5" strokeLinejoin="round" />
        {/* Front navy cover with stitched teal border */}
        <rect x="20" y="16" width="128" height="94" rx="5" fill="#24235a" stroke="#171426" strokeWidth="3.5" />
        <rect x="30" y="25" width="108" height="76" rx="2" fill="none" stroke="#3bb0c4" strokeWidth="2" strokeDasharray="6 5" />
        {/* Spine band & ribs */}
        <rect x="20" y="16" width="18" height="94" fill="#171426" />
        <line x1="20" y1="36" x2="38" y2="36" stroke="#3bb0c4" strokeWidth="3" />
        <line x1="20" y1="62" x2="38" y2="62" stroke="#8a3db8" strokeWidth="3" />
        <line x1="20" y1="88" x2="38" y2="88" stroke="#3bb0c4" strokeWidth="3" />
        {/* Cover emblem */}
        <polygon points="92,42 100,59 117,63 100,68 92,85 84,68 67,63 84,59" fill="#f6f3ea" stroke="#171426" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="92" cy="63" r="4.5" fill="#8a3db8" />
        {/* Brass-free silver corner clasps */}
        <path d="M134 16 L148 16 L148 30 L141 30 L141 23 L134 23 Z" fill="#f6f3ea" stroke="#171426" strokeWidth="2" />
        <path d="M134 110 L148 110 L148 96 L141 96 L141 103 L134 103 Z" fill="#f6f3ea" stroke="#171426" strokeWidth="2" />
      </g>
    </svg>
  );
}

/** Quirky dangling inked miniature whale / orca charm keychain (maritime motif!) */
export function WhaleCharmProp({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 96 108"
      className={className}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      {/* Keyring & stitched strap tag */}
      <circle cx="48" cy="14" r="9" fill="none" stroke="var(--ink-frame)" strokeWidth="3" />
      <rect x="44" y="21" width="8" height="16" rx="2" fill="#8a3db8" stroke="#171426" strokeWidth="2.2" />
      <line x1="48" y1="24" x2="48" y2="34" stroke="#f6f3ea" strokeWidth="1.2" strokeDasharray="2 2" />
      {/* Stitched plump mini-whale body */}
      <g transform="translate(48 64) rotate(8)">
        <path
          d="M-30 -2 Q-26 -24 2 -22 Q24 -20 30 -2 Q34 12 18 18 L-10 18 Q-28 16 -30 -2 Z"
          fill="#171426"
          stroke="var(--ink-frame)"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        {/* Crisp tail fluke */}
        <path
          d="M26 -2 Q38 -16 42 -6 Q36 2 41 12 Q30 10 24 4 Z"
          fill="#24235a"
          stroke="var(--ink-frame)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Cute cream belly patch + stitched edge */}
        <path
          d="M-24 6 Q-6 2 14 10 Q4 18 -12 16 Q-22 14 -24 6 Z"
          fill="#f6f3ea"
          stroke="#171426"
          strokeWidth="1.8"
        />
        {/* Iconic teal oval cheek/eye spot */}
        <ellipse cx="-14" cy="-6" rx="6" ry="3.8" fill="#3bb0c4" />
        <circle cx="-18" cy="-4" r="2.2" fill="#f6f3ea" />
        {/* Tiny fin */}
        <path d="M-4 8 Q-12 24 -22 19 Q-14 12 -8 6 Z" fill="#24235a" stroke="var(--ink-frame)" strokeWidth="2" />
      </g>
    </svg>
  );
}

/** Crossed drafting calipers & compass badge (original tool emblem) */
export function CrossedToolsProp({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 110 110"
      className={className}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      <circle cx="55" cy="55" r="46" fill="#24235a" stroke="var(--ink-frame)" strokeWidth="3" />
      <circle cx="55" cy="55" r="38" fill="none" stroke="#3bb0c4" strokeWidth="1.8" strokeDasharray="5 5" />
      {/* Crossed inked drafting bars */}
      <g stroke="#171426" strokeWidth="2.4" strokeLinejoin="round">
        <rect x="49" y="14" width="12" height="82" rx="3" fill="#3bb0c4" transform="rotate(42 55 55)" />
        <rect x="49" y="14" width="12" height="82" rx="3" fill="#8a3db8" transform="rotate(-42 55 55)" />
      </g>
      <circle cx="55" cy="55" r="10" fill="#f6f3ea" stroke="#171426" strokeWidth="2.8" />
      <circle cx="55" cy="55" r="3.5" fill="#171426" />
    </svg>
  );
}

/** Small stitched charm divider badge */
export function StitchedRule({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 my-1" aria-hidden="true">
      <div className="flex-1 h-0 border-t-2 border-dashed" style={{ borderColor: "var(--rule-strong)" }} />
      {label ? (
        <span
          className="font-mono-data text-[10px] font-semibold uppercase tracking-[0.18em] px-2.5 py-0.5 border-2 rounded-md"
          style={{ borderColor: "var(--ink-frame)", color: "var(--fg)", backgroundColor: "var(--surface)" }}
        >
          {label}
        </span>
      ) : (
        <span className="w-2.5 h-2.5 rotate-45 border-2 shrink-0" style={{ borderColor: "var(--ink-frame)", backgroundColor: "var(--data-teal-bar)" }} />
      )}
      <div className="flex-1 h-0 border-t-2 border-dashed" style={{ borderColor: "var(--rule-strong)" }} />
    </div>
  );
}
