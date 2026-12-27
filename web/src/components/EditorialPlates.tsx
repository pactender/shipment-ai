/**
 * Hand-crafted screenprint editorial SVG illustrations matching ShipActionMotion.tsx.
 * Strictly flat 4-color brand palette (ink #171426, paper #f6f3ea, navy #24235a,
 * teal #3bb0c4, purple #8a3db8). Zero text, zero gradients, zero sparkles, zero emoji.
 */

export function AssistantChartArt() {
  return (
    <svg
      viewBox="0 0 420 220"
      className="w-full h-full block"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      {/* Solid deep navy diagonal backdrop */}
      <rect width="420" height="220" fill="#171426" />
      <polygon points="0,0 245,0 165,220 0,220" fill="#24235a" />

      {/* Subtle sweeping chart route arcs */}
      <path d="M-10 185 Q110 70 235 128 T430 62" fill="none" stroke="#3bb0c4" strokeWidth="2.4" strokeDasharray="8 6" strokeLinecap="round" />
      <path d="M20 212 Q165 140 278 164 T435 108" fill="none" stroke="#8a3db8" strokeWidth="2.2" strokeLinecap="round" />

      {/* Open fanned maritime chart folio */}
      <g transform="translate(210 122) rotate(-6)">
        <path d="M-118 -46 L-4 -58 L-4 52 L-126 62 Z" fill="#f6f3ea" stroke="#171426" strokeWidth="3" strokeLinejoin="round" />
        <path d="M-4 -58 L112 -42 L120 64 L-4 52 Z" fill="#ece5d5" stroke="#171426" strokeWidth="3" strokeLinejoin="round" />
        {/* Crisp chart meridian lines */}
        <path d="M-102 -20 L-22 -28 M-106 8 L-22 0 M-110 34 L-22 26" stroke="#24235a" strokeWidth="1.6" strokeOpacity="0.45" />
        <path d="M16 -24 L94 -14 M16 6 L98 16 M16 34 L96 42" stroke="#24235a" strokeWidth="1.6" strokeOpacity="0.35" />
        {/* Ink plotted route line on folio */}
        <path d="M-92 30 Q-56 -22 -14 -4 Q32 18 82 -6" fill="none" stroke="#3bb0c4" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="-92" cy="30" r="5" fill="#8a3db8" stroke="#171426" strokeWidth="2" />
        <circle cx="82" cy="-6" r="5.5" fill="#3bb0c4" stroke="#171426" strokeWidth="2" />
      </g>

      {/* Bold 4-point compass rose resting over lower-right corner */}
      <g transform="translate(306 108)">
        <circle r="48" fill="#171426" stroke="#f6f3ea" strokeWidth="2.5" />
        <circle r="39" fill="none" stroke="#3bb0c4" strokeWidth="1.8" strokeDasharray="4 6" />
        {/* North/South/East/West points */}
        <polygon points="0,-42 9,-9 0,0 -9,-9" fill="#3bb0c4" stroke="#f6f3ea" strokeWidth="1.6" strokeLinejoin="round" />
        <polygon points="0,42 9,9 0,0 -9,9" fill="#f6f3ea" stroke="#171426" strokeWidth="1.6" strokeLinejoin="round" />
        <polygon points="42,0 9,9 0,0 9,-9" fill="#8a3db8" stroke="#f6f3ea" strokeWidth="1.6" strokeLinejoin="round" />
        <polygon points="-42,0 -9,9 0,0 -9,-9" fill="#24235a" stroke="#f6f3ea" strokeWidth="1.6" strokeLinejoin="round" />
        <circle r="6" fill="#f6f3ea" stroke="#171426" strokeWidth="2" />
      </g>

      {/* Minimal diamond chart stars */}
      <polygon points="74,42 78,50 86,54 78,58 74,66 70,58 62,54 70,50" fill="#3bb0c4" />
      <polygon points="368,36 371,42 377,45 371,48 368,54 365,48 359,45 365,42" fill="#f6f3ea" />
      <circle cx="132" cy="36" r="3" fill="#8a3db8" />
    </svg>
  );
}

export function LabPrismArt() {
  return (
    <svg
      viewBox="0 0 420 220"
      className="w-full h-full block"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      {/* Solid high-contrast deep canvas */}
      <rect width="420" height="220" fill="#171426" />
      {/* Bold stacked swell ribbons */}
      <path d="M0 176 Q105 152 210 174 T420 162 L420 220 L0 220 Z" fill="#24235a" />
      <path d="M0 192 Q115 174 228 196 T420 184 L420 220 L0 220 Z" fill="#3bb0c4" />
      <path d="M0 206 Q95 196 205 208 T420 200 L420 220 L0 220 Z" fill="#171426" />

      {/* Incoming single beam from left */}
      <line x1="0" y1="102" x2="152" y2="102" stroke="#f6f3ea" strokeWidth="5.5" />
      <circle cx="116" cy="102" r="5" fill="#f6f3ea" stroke="#171426" strokeWidth="2" />

      {/* Five branching probability paths emerging right */}
      <path d="M236 86 Q296 76 340 42 L420 36" fill="none" stroke="#3bb0c4" strokeWidth="8" strokeLinecap="round" />
      <path d="M242 96 Q304 90 348 74 L420 72" fill="none" stroke="#f6f3ea" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M246 106 L420 108" fill="none" stroke="#8a3db8" strokeWidth="7" strokeLinecap="round" />
      <path d="M240 116 Q304 128 352 140 L420 142" fill="none" stroke="#3f7ee8" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M232 126 Q294 148 342 172 L420 176" fill="none" stroke="#b67ce0" strokeWidth="3" strokeLinecap="round" strokeDasharray="7 5" />

      {/* Crisp node beads at probability splits */}
      <circle cx="340" cy="42" r="6.5" fill="#f6f3ea" stroke="#171426" strokeWidth="2.5" />
      <circle cx="348" cy="74" r="5.5" fill="#3bb0c4" stroke="#171426" strokeWidth="2.2" />
      <circle cx="322" cy="107" r="6" fill="#f6f3ea" stroke="#171426" strokeWidth="2.4" />
      <circle cx="352" cy="140" r="5" fill="#8a3db8" stroke="#171426" strokeWidth="2.2" />

      {/* Bold geometric Glass-Box diamond prism */}
      <g transform="translate(194 102)">
        <polygon points="0,-64 62,0 0,64 -62,0" fill="#24235a" stroke="#f6f3ea" strokeWidth="3.2" strokeLinejoin="round" />
        <polygon points="0,-64 62,0 0,64" fill="#8a3db8" fillOpacity="0.88" stroke="#f6f3ea" strokeWidth="2.4" strokeLinejoin="round" />
        <polygon points="0,-42 38,0 0,42 -38,0" fill="none" stroke="#3bb0c4" strokeWidth="2.6" strokeLinejoin="round" />
        <line x1="0" y1="-64" x2="0" y2="64" stroke="#f6f3ea" strokeWidth="2" />
        <circle cx="0" cy="0" r="8" fill="#f6f3ea" stroke="#171426" strokeWidth="2.4" />
      </g>

      {/* Subtle framing tick bars */}
      <line x1="36" y1="36" x2="72" y2="36" stroke="#3bb0c4" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="36" y1="46" x2="54" y2="46" stroke="#8a3db8" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
