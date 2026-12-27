"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Manga-Cover Commercial Ad Reel (5 fast-paced inked comic shots, ~12.2 s loop).
 * Strictly brand palette (ink #171426, obsidian #0e0d13, paper #f6f3ea,
 * navy #24235a, blue #3f7ee8, purple #8a3db8, teal #3bb0c4 — zero amber).
 * Zero gradients, zero 3D bloat, DPR-scaled Canvas, pauses on hidden tab,
 * honors prefers-reduced-motion.
 */

const SHOT_DURATION = 2.45;
const SHOT_COUNT = 5;

const SPEED_LINES = Array.from({ length: 34 }, (_, i) => ({
  y: ((i * 29) % 94 + 3) / 100,
  len: 0.14 + ((i * 19) % 28) / 100,
  speed: 2.3 + ((i * 13) % 28) / 10,
  w: i % 5 === 0 ? 3.0 : i % 3 === 0 ? 1.8 : 1.0,
  phase: (i * 0.37) % 1,
  color: i % 9 === 0 ? "teal" : i % 11 === 0 ? "purple" : i % 4 === 0 ? "paper" : "ink",
}));

const SHARDS = Array.from({ length: 28 }, (_, i) => ({
  angle: -Math.PI * 0.92 + (i / 27) * Math.PI * 0.88,
  speed: 0.42 + ((i * 23) % 58) / 100,
  size: 5 + ((i * 17) % 16),
  delay: ((i * 11) % 38) / 100,
  stretch: 1.5 + ((i * 7) % 18) / 10,
}));

export function ShipActionMotion({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [activeShot, setActiveShot] = useState(0);
  const shotOverrideRef = useRef<number | null>(null);
  const playingRef = useRef(true);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = mq.matches;
    if (reduced) setPlaying(false);

    let dark = document.documentElement.classList.contains("dark");
    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let elapsed = 0;
    let lastTs = performance.now();
    let reportedShot = 0;

    function colors() {
      if (dark) {
        return {
          sky: "#0e0d13",
          skyAlt: "#16151e",
          ink: "#050408",
          line: "#f4f1ea",
          paper: "#f4f1ea",
          navy: "#1b1936",
          navyDeep: "#09080c",
          blue: "#3f7ee8",
          teal: "#3bb0c4",
          purple: "#8a3db8",
          purpleBright: "#b67ce0",
        };
      }
      return {
        sky: "#f6f3ea",
        skyAlt: "#eae4d4",
        ink: "#171426",
        line: "#171426",
        paper: "#f6f3ea",
        navy: "#24235a",
        navyDeep: "#171426",
        blue: "#2d63c4",
        teal: "#3bb0c4",
        purple: "#8a3db8",
        purpleBright: "#8a3db8",
      };
    }

    function resize() {
      if (!canvas || !ctx) return;
      const rect = canvas.parentElement?.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect?.width ?? 680));
      height = Math.max(220, Math.floor(rect?.height ?? 380));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /** Crisp comic Ben-Day halftone pattern */
    function drawHalftoneCorner(
      c: ReturnType<typeof colors>,
      x: number,
      y: number,
      w: number,
      h: number,
      dotCol: string,
      step = 14,
      maxR = 3.2,
    ) {
      if (!ctx) return;
      ctx.save();
      ctx.fillStyle = dotCol;
      for (let gx = x; gx < x + w; gx += step) {
        for (let gy = y; gy < y + h; gy += step) {
          const d = 1 - Math.min(1, Math.hypot((gx - x) / w, (gy - y) / h));
          const r = d * maxR;
          if (r > 0.7) {
            ctx.beginPath();
            ctx.arc(gx, gy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    /** Manga-style angled caption sticker (clean, punchy, commercial rhythm) */
    function drawMangaStamp(
      c: ReturnType<typeof colors>,
      text: string,
      x: number,
      y: number,
      angle: number,
      bg: string,
      fg: string,
      slide: number,
    ) {
      if (!ctx) return;
      ctx.save();
      ctx.translate(x - (1 - slide) * 24, y);
      ctx.rotate(angle);
      const fontSize = Math.max(12, Math.min(20, width * 0.022));
      ctx.font = `900 ${fontSize}px 'Archivo Black', 'Space Grotesk', system-ui, sans-serif`;
      const tw = ctx.measureText(text).width;
      const pw = 16;
      const ph = 8;
      // Offset solid ink block shadow
      ctx.fillStyle = c.ink;
      ctx.fillRect(-pw + 4, -fontSize - ph + 4, tw + pw * 2, fontSize + ph * 2);
      // Sticker plate
      ctx.fillStyle = bg;
      ctx.fillRect(-pw, -fontSize - ph, tw + pw * 2, fontSize + ph * 2);
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-pw, -fontSize - ph, tw + pw * 2, fontSize + ph * 2);
      // Stitched corner accents
      ctx.strokeStyle = fg;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-pw + 5, -fontSize - ph + 5);
      ctx.lineTo(-pw + 14, -fontSize - ph + 5);
      ctx.moveTo(tw + pw - 14, ph - 5);
      ctx.lineTo(tw + pw - 5, ph - 5);
      ctx.stroke();

      ctx.fillStyle = fg;
      ctx.fillText(text, 0, -2);
      ctx.restore();
    }

    function drawSpeedLines(c: ReturnType<typeof colors>, t: number, slantY: number, alpha = 1) {
      if (!ctx) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      for (const l of SPEED_LINES) {
        const xNorm = 1.28 - ((t * l.speed + l.phase) % 1.68);
        const x1 = xNorm * width;
        const x2 = x1 + l.len * width;
        const y1 = l.y * height;
        ctx.strokeStyle =
          l.color === "teal" ? c.teal : l.color === "purple" ? c.purpleBright : l.color === "paper" ? c.paper : c.line;
        ctx.lineWidth = l.w;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y1 + slantY);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawWaveBand(
      baseY: number,
      amp: number,
      freq: number,
      phase: number,
      fill: string,
      outline: string,
      lw: number,
      crestColor?: string,
    ) {
      if (!ctx) return;
      const step = 12;
      ctx.beginPath();
      ctx.moveTo(-20, height + 20);
      for (let x = -20; x <= width + 20; x += step) {
        const s = Math.sin(x * freq + phase);
        const ridge = s * amp - Math.pow(Math.abs(Math.sin(x * freq * 0.5 + phase * 0.5)), 2.2) * (amp * 0.58);
        ctx.lineTo(x, baseY + ridge);
      }
      ctx.lineTo(width + 20, height + 20);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.strokeStyle = outline;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let x = -20; x <= width + 20; x += step) {
        const s = Math.sin(x * freq + phase);
        const ridge = s * amp - Math.pow(Math.abs(Math.sin(x * freq * 0.5 + phase * 0.5)), 2.2) * (amp * 0.58);
        if (x === -20) ctx.moveTo(x, baseY + ridge);
        else ctx.lineTo(x, baseY + ridge);
      }
      ctx.stroke();

      if (crestColor) {
        ctx.strokeStyle = crestColor;
        ctx.lineWidth = Math.max(1.6, lw * 0.85);
        ctx.beginPath();
        for (let x = -20; x <= width + 20; x += 48) {
          const s = Math.sin(x * freq + phase);
          const ridge = s * amp - Math.pow(Math.abs(Math.sin(x * freq * 0.5 + phase * 0.5)), 2.2) * (amp * 0.58);
          ctx.moveTo(x, baseY + ridge + 8);
          ctx.lineTo(x + 24, baseY + ridge + 5);
        }
        ctx.stroke();
      }
    }

    /** Bold stitched manga-inked ship side silhouette */
    function drawShipSide(c: ReturnType<typeof colors>, t: number, scale: number, outlineColor: string, silhouetteOnly = false) {
      if (!ctx) return;
      ctx.save();
      ctx.scale(scale, scale);

      const flutter = Math.sin(t * 22) * 8;
      const billow = 14 + Math.sin(t * 14) * 5;

      // Rigging cables
      ctx.strokeStyle = silhouetteOnly ? c.ink : outlineColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-12, -138);
      ctx.lineTo(-108, -14);
      ctx.moveTo(-12, -138);
      ctx.lineTo(132, -32);
      ctx.moveTo(-58, -112);
      ctx.lineTo(-125, -18);
      ctx.stroke();

      // Rear mast
      ctx.fillStyle = silhouetteOnly ? c.ink : c.navyDeep;
      ctx.fillRect(-62, -112, 6, 108);

      // Aft purple sail with stitched manga seams
      ctx.beginPath();
      ctx.moveTo(-59, -108);
      ctx.quadraticCurveTo(-59 + billow * 2.1, -66, -12, -26);
      ctx.lineTo(-96, -24);
      ctx.quadraticCurveTo(-78, -68, -59, -108);
      ctx.closePath();
      ctx.fillStyle = silhouetteOnly ? c.ink : c.purple;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.8;
      ctx.stroke();

      if (!silhouetteOnly) {
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = c.paper;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-74, -80);
        ctx.quadraticCurveTo(-48 + billow * 0.8, -74, -40, -74);
        ctx.moveTo(-85, -52);
        ctx.quadraticCurveTo(-46 + billow, -48, -26, -48);
        ctx.stroke();
        ctx.restore();
      }

      // Main mast
      ctx.fillStyle = silhouetteOnly ? c.ink : c.navyDeep;
      ctx.fillRect(-15, -148, 8, 144);

      // Whipping forked pennant
      ctx.beginPath();
      ctx.moveTo(-7, -148);
      ctx.quadraticCurveTo(-44, -158 + flutter, -84, -142 - flutter * 0.6);
      ctx.lineTo(-68, -135 - flutter * 0.25);
      ctx.lineTo(-82, -124 - flutter * 0.5);
      ctx.quadraticCurveTo(-44, -138 + flutter * 0.7, -7, -136);
      ctx.closePath();
      ctx.fillStyle = silhouetteOnly ? c.ink : c.teal;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Main fore sail (teal + ink crosshatch shadow!)
      ctx.beginPath();
      ctx.moveTo(-8, -136);
      ctx.quadraticCurveTo(58 + billow * 1.4, -92, 64 + billow * 0.7, -22);
      ctx.lineTo(-10, -24);
      ctx.quadraticCurveTo(10 + billow * 0.45, -78, -8, -136);
      ctx.closePath();
      ctx.fillStyle = silhouetteOnly ? c.ink : c.teal;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 3.0;
      ctx.stroke();

      if (!silhouetteOnly) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-8, -136);
        ctx.quadraticCurveTo(10 + billow * 0.45, -78, -10, -24);
        ctx.lineTo(16, -24);
        ctx.quadraticCurveTo(30 + billow * 0.5, -78, 8, -124);
        ctx.closePath();
        ctx.fillStyle = "rgba(23, 20, 38, 0.28)";
        ctx.fill();
        ctx.clip();
        ctx.strokeStyle = "rgba(23, 20, 38, 0.5)";
        ctx.lineWidth = 1.2;
        for (let hy = -132; hy < -20; hy += 7) {
          ctx.beginPath();
          ctx.moveTo(-16, hy);
          ctx.lineTo(36, hy - 8);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Forward jib sail
      ctx.beginPath();
      ctx.moveTo(4, -124);
      ctx.quadraticCurveTo(78 + billow * 0.9, -76, 128, -32);
      ctx.lineTo(66, -24);
      ctx.quadraticCurveTo(46, -68, 4, -124);
      ctx.closePath();
      ctx.fillStyle = silhouetteOnly ? c.ink : c.paper;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Bowsprit spear
      ctx.strokeStyle = silhouetteOnly ? c.ink : outlineColor;
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(86, -16);
      ctx.lineTo(152, -40);
      ctx.stroke();

      // Sweeping hull with ink crosshatching
      ctx.beginPath();
      ctx.moveTo(-118, -24);
      ctx.lineTo(-92, -24);
      ctx.lineTo(-82, -34);
      ctx.lineTo(-42, -34);
      ctx.lineTo(-34, -14);
      ctx.lineTo(62, -14);
      ctx.lineTo(118, -28);
      ctx.quadraticCurveTo(104, 16, 70, 28);
      ctx.lineTo(-94, 28);
      ctx.lineTo(-118, -24);
      ctx.closePath();
      ctx.fillStyle = silhouetteOnly ? c.ink : c.navy;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      if (!silhouetteOnly) {
        ctx.strokeStyle = c.teal;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-104, 4);
        ctx.lineTo(94, 4);
        ctx.stroke();

        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = c.paper;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-100, 14);
        ctx.lineTo(84, 14);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Bow spray fan
      const sprayS = 0.85 + Math.sin(t * 20) * 0.28;
      ctx.fillStyle = c.paper;
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(72, 22);
      ctx.lineTo(108, 4 - 26 * sprayS);
      ctx.lineTo(96, 14);
      ctx.lineTo(136 + 14 * sprayS, -4 - 16 * sprayS);
      ctx.lineTo(110, 22);
      ctx.lineTo(150, 18);
      ctx.lineTo(84, 30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    /** SHOT 1 — Commercial Title Slam */
    function renderShotTitle(c: ReturnType<typeof colors>, localT: number, p: number) {
      if (!ctx) return;
      ctx.fillStyle = dark ? c.navyDeep : c.purple;
      ctx.fillRect(0, 0, width, height);

      // Bold angled paper/obsidian panel slash
      ctx.fillStyle = c.navy;
      ctx.beginPath();
      ctx.moveTo(width * 0.42, 0);
      ctx.lineTo(width, 0);
      ctx.lineTo(width, height);
      ctx.lineTo(width * 0.24, height);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(width * 0.42, 0);
      ctx.lineTo(width * 0.24, height);
      ctx.stroke();

      drawHalftoneCorner(c, 0, 0, width * 0.45, height * 0.65, c.paper, 15, 2.8);
      drawSpeedLines(c, localT, -16, 0.4);

      // Dynamic oversized tilted ship sweeping behind the title
      const shipX = width * (0.72 - Math.min(1, p * 1.4) * 0.08);
      const shipY = height * 0.66 + Math.sin(localT * 10) * 7;
      ctx.save();
      ctx.translate(shipX, shipY);
      ctx.rotate(-0.11);
      const sc = Math.min(width / 500, height / 310) * 1.08;
      drawShipSide(c, localT, sc, c.paper, false);
      ctx.restore();

      drawWaveBand(height * 0.80, 18, 0.017, localT * 10, c.teal, c.ink, 2.8, c.paper);

      // Huge manga-cover display title slamming in
      const slam = Math.min(1, p * 4.5);
      const titleSize = Math.max(36, Math.min(72, width * 0.088));
      ctx.save();
      ctx.translate(width * 0.07, height * 0.44);
      ctx.scale(1.16 - 0.16 * slam, 1.16 - 0.16 * slam);
      ctx.rotate(-0.04);
      ctx.font = `900 ${titleSize}px 'Archivo Black', 'Space Grotesk', system-ui, sans-serif`;
      // Bold offset ink shadow
      ctx.fillStyle = c.ink;
      ctx.fillText("SHIPMENT", 6, 6);
      ctx.fillStyle = c.paper;
      ctx.fillText("SHIPMENT", 0, 0);
      ctx.fillStyle = c.ink;
      ctx.fillText("AI.", 6, titleSize * 0.94 + 6);
      ctx.fillStyle = c.teal;
      ctx.fillText("AI.", 0, titleSize * 0.94);
      ctx.restore();

      drawMangaStamp(c, "VOL. 01 · NOT LOGISTICS", width * 0.08, height * 0.18, -0.04, c.paper, c.ink, slam);
    }

    /** SHOT 2 — Wide Storm Dash */
    function renderShotWide(c: ReturnType<typeof colors>, localT: number, p: number) {
      if (!ctx) return;
      ctx.fillStyle = c.sky;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = c.navy;
      ctx.beginPath();
      ctx.moveTo(width * 0.56, 0);
      ctx.lineTo(width, 0);
      ctx.lineTo(width, height);
      ctx.lineTo(width * 0.34, height);
      ctx.closePath();
      ctx.fill();

      const discR = Math.min(width, height) * 0.25;
      ctx.beginPath();
      ctx.arc(width * 0.64, height * 0.42, discR, 0, Math.PI * 2);
      ctx.fillStyle = c.purple;
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(width * 0.64, height * 0.42, discR + 12, -0.4, 2.2);
      ctx.stroke();

      drawHalftoneCorner(c, width * 0.65, 0, width * 0.35, height * 0.5, c.teal, 14, 2.6);
      drawSpeedLines(c, localT, -12, 0.55);

      drawWaveBand(height * 0.68, 16, 0.014, localT * 7.5, c.navyDeep, c.line, 2.2);

      const shipX = width * (0.40 + p * 0.15);
      const shipY = height * 0.64 + Math.sin(localT * 11) * 9;
      ctx.save();
      ctx.translate(shipX, shipY);
      ctx.rotate(-0.07 + Math.sin(localT * 9.5) * 0.04);
      const sc = Math.min(width / 460, height / 310) * 1.04;
      drawShipSide(c, localT, sc, dark ? c.paper : c.ink, false);
      ctx.restore();

      drawWaveBand(height * 0.79, 22, 0.018, localT * 11.5 + 1.2, c.teal, c.ink, 2.8, c.paper);
      drawWaveBand(height * 0.90, 18, 0.022, localT * 15.2 + 2.5, c.navyDeep, c.paper, 2.0);

      drawMangaStamp(c, "LIVE WEB · CITATIONS", width * 0.06, height * 0.19, -0.025, c.teal, c.ink, Math.min(1, p * 4));
    }

    /** SHOT 3 — Upgraded Manga Prow Crash Impact! */
    function renderShotImpact(c: ReturnType<typeof colors>, localT: number, p: number) {
      if (!ctx) return;
      // Sharp 2-frame inverted impact flash
      if (p < 0.04) {
        ctx.fillStyle = c.paper;
        ctx.fillRect(0, 0, width, height);
        return;
      }
      if (p < 0.068) {
        ctx.fillStyle = c.teal;
        ctx.fillRect(0, 0, width, height);
        return;
      }

      const shakeX = Math.sin(localT * 78) * Math.max(0, 1 - p * 1.1) * 11;
      const shakeY = Math.cos(localT * 62) * Math.max(0, 1 - p * 1.1) * 8;

      ctx.save();
      ctx.translate(shakeX, shakeY);
      ctx.fillStyle = c.navyDeep;
      ctx.fillRect(-24, -24, width + 48, height + 48);

      // Dramatic split manga crash panels
      ctx.fillStyle = c.teal;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.10);
      ctx.lineTo(width, height * 0.44);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      // Secondary sharp purple diagonal wedge behind wave
      ctx.fillStyle = c.purple;
      ctx.beginPath();
      ctx.moveTo(width * 0.46, 0);
      ctx.lineTo(width, 0);
      ctx.lineTo(width, height * 0.46);
      ctx.closePath();
      ctx.fill();

      // High-intensity radial manga impact burst lines
      const cx = width * 0.60;
      const cy = height * 0.62;
      for (let i = 0; i < 42; i++) {
        const ang = (i / 42) * Math.PI * 2 + localT * 0.18;
        const inner = 42 + (i % 4) * 20 + p * 28;
        const outer = Math.max(width, height) * 0.95;
        ctx.strokeStyle = i % 5 === 0 ? c.purpleBright : i % 2 === 0 ? c.paper : c.ink;
        ctx.lineWidth = i % 4 === 0 ? 3.8 : 1.3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
        ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
        ctx.stroke();
      }

      // Close-up tilted bow slamming hard into the wave
      ctx.save();
      ctx.translate(width * 0.27 + p * 54, height * 0.56 - p * 16);
      ctx.rotate(-0.24 + Math.sin(localT * 20) * 0.035);
      const s = Math.min(width, height) / 210;
      ctx.scale(s, s);

      // Jib sail tearing across frame
      ctx.beginPath();
      ctx.moveTo(-125, -185);
      ctx.quadraticCurveTo(44, -98, 150, -18);
      ctx.lineTo(-125, -10);
      ctx.closePath();
      ctx.fillStyle = c.purple;
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 3.4;
      ctx.stroke();

      // Heavy inked prow hull
      ctx.beginPath();
      ctx.moveTo(-195, -26);
      ctx.lineTo(98, -26);
      ctx.quadraticCurveTo(72, 64, -26, 98);
      ctx.lineTo(-195, 98);
      ctx.closePath();
      ctx.fillStyle = c.ink;
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 4.0;
      ctx.stroke();

      // Bowsprit spear punching into splash
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 7.0;
      ctx.beginPath();
      ctx.moveTo(72, -18);
      ctx.lineTo(222, -74);
      ctx.stroke();
      ctx.strokeStyle = c.teal;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(80, 10);
      ctx.lineTo(-185, 10);
      ctx.stroke();
      ctx.restore();

      // Explosive angular spray shards flying outward
      for (const sh of SHARDS) {
        const life = ((p * 1.48 - sh.delay) + 1) % 1;
        const dist = 30 + life * Math.min(width, height) * sh.speed * 0.9;
        const sx = cx + Math.cos(sh.angle) * dist;
        const sy = cy + Math.sin(sh.angle) * dist;
        const sz = sh.size * (1 - life * 0.42);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sh.angle);
        ctx.beginPath();
        ctx.moveTo(-sz * sh.stretch, 0);
        ctx.lineTo(sz * 0.5, -sz * 0.6);
        ctx.lineTo(sz * sh.stretch, 0);
        ctx.lineTo(sz * 0.5, sz * 0.6);
        ctx.closePath();
        ctx.fillStyle = sh.size > 14 ? c.paper : sh.size > 9 ? c.teal : c.ink;
        ctx.fill();
        ctx.strokeStyle = c.paper;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }

      // Massive Hokusai-meets-manga curled wave wall
      ctx.beginPath();
      ctx.moveTo(width * 0.50, height + 16);
      ctx.quadraticCurveTo(width * 0.52, height * 0.38, width * 0.87, height * 0.28);
      ctx.quadraticCurveTo(width * 0.72, height * 0.49, width * 0.98, height * 0.54);
      ctx.lineTo(width + 24, height + 24);
      ctx.closePath();
      ctx.fillStyle = c.paper;
      ctx.fill();
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 3.8;
      ctx.stroke();

      // Inner wave rib ink lines
      ctx.strokeStyle = c.navy;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(width * 0.58, height * 0.96);
      ctx.quadraticCurveTo(width * 0.60, height * 0.52, width * 0.82, height * 0.38);
      ctx.moveTo(width * 0.65, height * 0.96);
      ctx.quadraticCurveTo(width * 0.68, height * 0.62, width * 0.88, height * 0.48);
      ctx.stroke();

      // Bold angled stamp
      drawMangaStamp(c, "EXACT MATH · ZERO-EVAL", width * 0.06, height * 0.20, -0.05, c.paper, c.ink, Math.min(1, p * 4.5));
      ctx.restore();
    }

    /** SHOT 4 — Top-Down Wake Splitting into Probability Ribbons */
    function renderShotTopDown(c: ReturnType<typeof colors>, localT: number, p: number) {
      if (!ctx) return;
      ctx.fillStyle = c.navy;
      ctx.fillRect(0, 0, width, height);

      const stripeStep = 54;
      const offset = (localT * 460) % stripeStep;
      ctx.strokeStyle = "rgba(59, 176, 196, 0.20)";
      ctx.lineWidth = 2;
      for (let x = -height; x < width + height; x += stripeStep) {
        ctx.beginPath();
        ctx.moveTo(x - offset, 0);
        ctx.lineTo(x - offset + height * 0.42, height);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(width * 0.58, height * 0.50);
      ctx.rotate(-0.34 + Math.sin(localT * 6) * 0.03);

      // 5 branching probability wake ribbons fanning out behind the ship
      const ribbonColors = [c.teal, c.paper, c.purpleBright, c.blue, c.teal];
      for (let r = 0; r < 5; r++) {
        const spreadY = (r - 2) * (38 + p * 18);
        ctx.strokeStyle = ribbonColors[r];
        ctx.lineWidth = r === 1 ? 6 : 4;
        ctx.beginPath();
        ctx.moveTo(40, 0);
        ctx.quadraticCurveTo(-90, spreadY * 0.4, -360, spreadY * 1.4);
        ctx.stroke();
        // Crisp node beads along branches
        const bx = -140 - (r * 22);
        const by = spreadY * 0.65;
        ctx.fillStyle = c.ink;
        ctx.strokeStyle = ribbonColors[r];
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(bx, by, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      const sc = Math.min(width, height) / 300;
      ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.moveTo(118, 0);
      ctx.quadraticCurveTo(60, -34, -22, -32);
      ctx.lineTo(-96, -24);
      ctx.lineTo(-96, 24);
      ctx.lineTo(-22, 32);
      ctx.quadraticCurveTo(60, 34, 118, 0);
      ctx.closePath();
      ctx.fillStyle = c.ink;
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 3.0;
      ctx.stroke();

      const flap = Math.sin(localT * 16) * 6;
      ctx.beginPath();
      ctx.moveTo(20, -96);
      ctx.quadraticCurveTo(56 + flap, 0, 20, 96);
      ctx.quadraticCurveTo(32 + flap * 0.5, 0, 20, -96);
      ctx.closePath();
      ctx.fillStyle = c.teal;
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-42, -74);
      ctx.quadraticCurveTo(-12 - flap * 0.7, 0, -42, 74);
      ctx.quadraticCurveTo(-30, 0, -42, -74);
      ctx.closePath();
      ctx.fillStyle = c.purple;
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.restore();

      drawMangaStamp(c, "GLASS BOX · NANOCHAT", width * 0.06, height * 0.19, 0.02, c.purple, c.paper, Math.min(1, p * 4));
    }

    /** SHOT 5 — Commercial End Card */
    function renderShotEndCard(c: ReturnType<typeof colors>, localT: number, p: number) {
      if (!ctx) return;
      ctx.fillStyle = dark ? c.sky : c.ink;
      ctx.fillRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.48;
      const r = Math.min(width, height) * (0.31 + Math.sin(p * Math.PI) * 0.03);

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = c.teal;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.76, 0, Math.PI * 2);
      ctx.fillStyle = c.purple;
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(localT * 0.45);
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        ctx.strokeStyle = c.paper;
        ctx.lineWidth = i % 2 === 0 ? 2.4 : 1.0;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * (r + 12), Math.sin(ang) * (r + 12));
        ctx.lineTo(Math.cos(ang) * (r + 80), Math.sin(ang) * (r + 80));
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.translate(width * (0.36 + p * 0.24), height * 0.62 - Math.sin(p * Math.PI) * 16);
      ctx.rotate(-0.12 + p * 0.14);
      const sc = Math.min(width / 470, height / 310) * 1.1;
      drawShipSide(c, localT, sc, c.paper, true);
      ctx.restore();

      drawWaveBand(height * 0.74, 24, 0.015, localT * 10.5, c.navyDeep, c.paper, 3.0);

      drawMangaStamp(c, "WEB · LAB · CLI", width * 0.5 - 88, height * 0.17, -0.02, c.paper, c.ink, Math.min(1, p * 4));
    }

    function drawFrame(nowTs: number) {
      if (!ctx) return;
      const dt = Math.min((nowTs - lastTs) / 1000, 0.05);
      lastTs = nowTs;
      if (playingRef.current && !reduced) {
        elapsed += dt;
      }

      const totalCycle = SHOT_DURATION * SHOT_COUNT;
      let cyclePos = elapsed % totalCycle;
      if (shotOverrideRef.current !== null) {
        elapsed = shotOverrideRef.current * SHOT_DURATION + 0.45;
        cyclePos = elapsed % totalCycle;
        shotOverrideRef.current = null;
      }

      const shotIdx = Math.floor(cyclePos / SHOT_DURATION) % SHOT_COUNT;
      const shotLocal = cyclePos - shotIdx * SHOT_DURATION;
      const progress = shotLocal / SHOT_DURATION;

      if (shotIdx !== reportedShot) {
        reportedShot = shotIdx;
        setActiveShot(shotIdx);
      }

      const c = colors();
      if (shotIdx === 0) renderShotTitle(c, elapsed, progress);
      else if (shotIdx === 1) renderShotWide(c, elapsed, progress);
      else if (shotIdx === 2) renderShotImpact(c, elapsed, progress);
      else if (shotIdx === 3) renderShotTopDown(c, elapsed, progress);
      else renderShotEndCard(c, elapsed, progress);

      // Sharp diagonal shutter wipe on final 8% of each cut
      if (progress > 0.92 && !reduced) {
        const w = (progress - 0.92) / 0.08;
        ctx.fillStyle = c.ink;
        ctx.beginPath();
        ctx.moveTo(width * (1.2 - w * 1.5), 0);
        ctx.lineTo(width + 40, 0);
        ctx.lineTo(width + 40, height);
        ctx.lineTo(width * (0.95 - w * 1.5), height);
        ctx.closePath();
        ctx.fill();
      }
    }

    function loop(ts: number) {
      drawFrame(ts);
      if (!reduced && !document.hidden) {
        raf = window.requestAnimationFrame(loop);
      }
    }

    const ro = new ResizeObserver(() => {
      resize();
      drawFrame(performance.now());
    });
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const themeObs = new MutationObserver(() => {
      dark = document.documentElement.classList.contains("dark");
      drawFrame(performance.now());
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    const onVis = () => {
      if (!document.hidden && !reduced) {
        lastTs = performance.now();
        window.cancelAnimationFrame(raf);
        raf = window.requestAnimationFrame(loop);
      }
    };
    const onReduced = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      if (reduced) setPlaying(false);
      drawFrame(performance.now());
    };

    document.addEventListener("visibilitychange", onVis);
    mq.addEventListener("change", onReduced);

    resize();
    if (reduced) drawFrame(performance.now());
    else raf = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      themeObs.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      mq.removeEventListener("change", onReduced);
    };
  }, []);

  return (
    <div
      className={`relative border-2 overflow-hidden select-none ${className}`}
      style={{ borderColor: "var(--ink-frame)", backgroundColor: "var(--bg)" }}
      aria-label="Shipment AI manga commercial reel"
    >
      <canvas
        ref={canvasRef}
        onClick={() => setPlaying((p) => !p)}
        className="block w-full h-full cursor-pointer"
      />

      {/* Minimal cut scrubber & play toggle */}
      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {[0, 1, 2, 3, 4].map((idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Jump to shot ${idx + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                shotOverrideRef.current = idx;
                setActiveShot(idx);
              }}
              className="h-1.5 transition-all cursor-pointer"
              style={{
                width: activeShot === idx ? "24px" : "10px",
                backgroundColor: activeShot === idx ? "#3bb0c4" : "rgba(246, 243, 234, 0.55)",
                border: "1px solid #0e0d13",
              }}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPlaying((p) => !p);
          }}
          className="pointer-events-auto font-mono-data text-[10px] px-2 py-0.5 rounded-md cursor-pointer"
          style={{
            backgroundColor: "#0e0d13",
            color: "#f4f1ea",
            border: "1px solid #f4f1ea",
          }}
        >
          {playing ? "Pause" : "Play"}
        </button>
      </div>
    </div>
  );
}
