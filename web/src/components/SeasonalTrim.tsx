"use client";

import { useEffect, useState } from "react";

export type Season = "winter" | "spring" | "summer" | "autumn";

export function detectSeason(date = new Date()): Season {
  const m = date.getMonth(); // 0=Jan ... 11=Dec
  if (m === 11 || m === 0 || m === 1) return "winter";
  if (m >= 2 && m <= 4) return "spring";
  if (m >= 5 && m <= 7) return "summer";
  return "autumn";
}

export const SEASON_META: Record<Season, { label: string; accent: string }> = {
  winter: { label: "Winter", accent: "#f6f3ea" },
  spring: { label: "Spring", accent: "#3bb0c4" },
  summer: { label: "Summer", accent: "#3f7ee8" },
  autumn: { label: "Autumn", accent: "#8a3db8" },
};

/**
 * Crisp ink-edged seasonal trim resting along the top rim of the chatbox composer.
 * Adapts automatically to the current month while staying strictly inside the
 * Shipment AI brand palette (paper, ink, navy, blue, purple, teal — no amber).
 * Zero overlap with text inputs; pointer-events-none.
 */
export function SeasonalTrim({ enabled = true, seasonOverride }: { enabled?: boolean; seasonOverride?: Season }) {
  const [season, setSeason] = useState<Season>("winter");

  useEffect(() => {
    setSeason(seasonOverride ?? detectSeason());
  }, [seasonOverride]);

  if (!enabled) return null;

  if (season === "winter") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none w-full overflow-hidden -mb-[1.5px] relative z-10 px-1.5"
      >
        {/* Crisp manga-inked scalloped snow bank across top rim of chatbox */}
        <svg viewBox="0 0 720 22" className="w-full h-[18px] block" preserveAspectRatio="none">
          <path
            d="M0,22 L0,16 Q22,7 48,13 Q80,3 118,12 Q160,6 196,14 Q242,4 286,12 Q334,5 376,13 Q424,2 468,12 Q516,6 562,14 Q608,4 654,12 Q690,8 720,16 L720,22 Z"
            fill="#f6f3ea"
            stroke="#171426"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Subtle cool teal snow-shadow crease */}
          <path
            d="M18,17 Q48,14 82,16 M174,17 Q228,13 278,16 M358,17 Q418,12 468,16 M552,17 Q612,13 662,16"
            fill="none"
            stroke="#3bb0c4"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeOpacity="0.65"
          />
          {/* Tiny ink snow-puff corner accents */}
          <circle cx="94" cy="5" r="2.2" fill="#f6f3ea" stroke="#171426" strokeWidth="1.4" />
          <circle cx="446" cy="4" r="2" fill="#f6f3ea" stroke="#171426" strokeWidth="1.4" />
          <circle cx="628" cy="5" r="2.2" fill="#f6f3ea" stroke="#171426" strokeWidth="1.4" />
        </svg>
      </div>
    );
  }

  if (season === "spring") {
    return (
      <div aria-hidden="true" className="pointer-events-none w-full overflow-hidden -mb-[2px] relative z-10 px-3">
        <svg viewBox="0 0 720 20" className="w-full h-[16px] block" preserveAspectRatio="none">
          <path d="M0,19 Q180,15 360,18 T720,17" fill="none" stroke="#3bb0c4" strokeWidth="2" />
          <polygon points="46,16 54,4 66,11 58,18" fill="#3bb0c4" stroke="#171426" strokeWidth="1.8" strokeLinejoin="round" />
          <polygon points="108,17 118,6 128,14" fill="#b67ce0" stroke="#171426" strokeWidth="1.6" strokeLinejoin="round" />
          <polygon points="592,16 604,4 614,13 604,18" fill="#8a3db8" stroke="#171426" strokeWidth="1.8" strokeLinejoin="round" />
          <polygon points="658,17 668,7 678,15" fill="#f6f3ea" stroke="#171426" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }

  if (season === "summer") {
    return (
      <div aria-hidden="true" className="pointer-events-none w-full overflow-hidden -mb-[1.5px] relative z-10 px-1.5">
        <svg viewBox="0 0 720 20" className="w-full h-[15px] block" preserveAspectRatio="none">
          <path
            d="M0,20 L0,13 Q45,5 90,13 T180,13 T270,13 T360,13 T450,13 T540,13 T630,13 T720,13 L720,20 Z"
            fill="#3bb0c4"
            stroke="#171426"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M22,12 Q45,8 68,12 M202,12 Q225,8 248,12 M382,12 Q405,8 428,12 M562,12 Q585,8 608,12" fill="none" stroke="#f6f3ea" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  // Autumn — geometric ink-edged purple/navy/paper leaves
  return (
    <div aria-hidden="true" className="pointer-events-none w-full overflow-hidden -mb-[2px] relative z-10 px-3">
      <svg viewBox="0 0 720 20" className="w-full h-[16px] block" preserveAspectRatio="none">
        <polygon points="34,17 48,4 64,12 52,18" fill="#8a3db8" stroke="#171426" strokeWidth="1.8" strokeLinejoin="round" />
        <polygon points="104,18 118,7 132,16 116,19" fill="#24235a" stroke="#171426" strokeWidth="1.6" strokeLinejoin="round" />
        <polygon points="602,17 616,5 632,13 618,18" fill="#b67ce0" stroke="#171426" strokeWidth="1.8" strokeLinejoin="round" />
        <polygon points="668,17 680,7 694,15" fill="#3bb0c4" stroke="#171426" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
