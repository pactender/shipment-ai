"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Fast-paced hand-inked 2D action motion graphic reel.
 * Four rapid hard-cut shots of a stylized sailing ship tearing through swells,
 * rendered on a DPR-scaled Canvas in flat cel-shaded brand colors:
 *   ink #171426, paper #f6f3ea, navy #24235a, blue #3f7ee8,
 *   purple #8a3db8, teal #3bb0c4.
 * Zero gradients, zero 3D, zero emoji, zero text gimmicks.
 * Honors prefers-reduced-motion and pauses when the tab is hidden.
 */

const SHOT_DURATION = 2.15; // seconds per fast cut
const SHOT_COUNT = 4;

interface SpeedLine {
  y: number;
  len: number;
  speed: number;
  w: number;
  phase: number;
  color: "ink" | "teal" | "purple" | "paper";
}

interface Shard {
  angle: number;
  speed: number;
  size: number;
  delay: number;
  stretch: number;
}

const SPEED_LINES: SpeedLine[] = Array.from({ length: 28 }, (_, i) => ({
  y: ((i * 37) % 94 + 3) / 100,
  len: 0.14 + ((i * 19) % 26) / 100,
  speed: 2.2 + ((i * 13) % 28) / 10,
  w: i % 5 === 0 ? 2.6 : i % 3 === 0 ? 1.6 : 1.0,
  phase: (i * 0.31) % 1,
  color: i % 9 === 0 ? "teal" : i % 11 === 0 ? "purple" : i % 4 === 0 ? "paper" : "ink",
}));

const SHARDS: Shard[] = Array.from({ length: 24 }, (_, i) => ({
  angle: -Math.PI * 0.88 + (i / 23) * Math.PI * 0.82,
  speed: 0.45 + ((i * 23) % 55) / 100,
  size: 5 + ((i * 17) % 14),
  delay: ((i * 11) % 40) / 100,
  stretch: 1.4 + ((i * 7) % 18) / 10,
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
          sky: "#171426",
          skyAlt: "#1f1a36",
          ink: "#0f0d1b",
          line: "#f6f3ea",
          paper: "#f6f3ea",
          navy: "#24235a",
          navyDeep: "#14122e",
          blue: "#3f7ee8",
          teal: "#3bb0c4",
          purple: "#8a3db8",
          purpleBright: "#b67ce0",
        };
      }
      return {
        sky: "#f6f3ea",
        skyAlt: "#ece6d6",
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
      width = Math.max(280, Math.floor(rect?.width ?? 560));
      height = Math.max(220, Math.floor(rect?.height ?? 380));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawSpeedLines(c: ReturnType<typeof colors>, t: number, slantY: number, alpha = 1) {
      if (!ctx) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      for (const l of SPEED_LINES) {
        const xNorm = 1.25 - (((t * l.speed + l.phase) % 1.65));
        const x1 = xNorm * width;
        const x2 = x1 + l.len * width;
        const y1 = l.y * height;
        ctx.strokeStyle =
          l.color === "teal"
            ? c.teal
            : l.color === "purple"
              ? c.purpleBright
              : l.color === "paper"
                ? c.paper
                : c.line;
        ctx.lineWidth = l.w;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y1 + slantY);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawWaveBand(
      c: ReturnType<typeof colors>,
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
        // Sharpen wave crests using abs(sin) blend for graphic-novel swell profile
        const s = Math.sin(x * freq + phase);
        const ridge = s * amp - Math.pow(Math.abs(Math.sin(x * freq * 0.5 + phase * 0.5)), 2.2) * (amp * 0.55);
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
        const ridge = s * amp - Math.pow(Math.abs(Math.sin(x * freq * 0.5 + phase * 0.5)), 2.2) * (amp * 0.55);
        if (x === -20) ctx.moveTo(x, baseY + ridge);
        else ctx.lineTo(x, baseY + ridge);
      }
      ctx.stroke();

      if (crestColor) {
        ctx.strokeStyle = crestColor;
        ctx.lineWidth = Math.max(1.5, lw * 0.85);
        ctx.beginPath();
        for (let x = -20; x <= width + 20; x += 48) {
          const s = Math.sin(x * freq + phase);
          const ridge = s * amp - Math.pow(Math.abs(Math.sin(x * freq * 0.5 + phase * 0.5)), 2.2) * (amp * 0.55);
          ctx.moveTo(x, baseY + ridge + 8);
          ctx.lineTo(x + 22, baseY + ridge + 5);
        }
        ctx.stroke();
      }
    }

    /** Bold hand-inked ship side silhouette with billowing sails & snapping pennant */
    function drawShipSide(c: ReturnType<typeof colors>, t: number, scale: number, outlineColor: string, silhouetteOnly = false) {
      if (!ctx) return;
      ctx.save();
      ctx.scale(scale, scale);

      const flutter = Math.sin(t * 22) * 8;
      const billow = 14 + Math.sin(t * 14) * 5;

      // Rigging cables (back)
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

      // Aft purple sail (billowing hard right)
      ctx.beginPath();
      ctx.moveTo(-59, -108);
      ctx.quadraticCurveTo(-59 + billow * 2.1, -66, -12, -26);
      ctx.lineTo(-96, -24);
      ctx.quadraticCurveTo(-78, -68, -59, -108);
      ctx.closePath();
      ctx.fillStyle = silhouetteOnly ? c.ink : c.purple;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Graphic sail seam ribs
      if (!silhouetteOnly) {
        ctx.strokeStyle = c.ink;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-74, -80);
        ctx.quadraticCurveTo(-48 + billow * 0.8, -74, -42, -74);
        ctx.moveTo(-85, -52);
        ctx.quadraticCurveTo(-46 + billow, -48, -28, -48);
        ctx.stroke();
      }

      // Main mast
      ctx.fillStyle = silhouetteOnly ? c.ink : c.navyDeep;
      ctx.fillRect(-15, -148, 8, 144);

      // Whipping forked pennant banner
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
      ctx.lineWidth = 2.1;
      ctx.stroke();

      // Huge main fore sail (billowing teal)
      ctx.beginPath();
      ctx.moveTo(-8, -136);
      ctx.quadraticCurveTo(58 + billow * 1.4, -92, 64 + billow * 0.7, -22);
      ctx.lineTo(-10, -24);
      ctx.quadraticCurveTo(10 + billow * 0.45, -78, -8, -136);
      ctx.closePath();
      ctx.fillStyle = silhouetteOnly ? c.ink : c.teal;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.8;
      ctx.stroke();

      // Cel shadow strip on teal sail
      if (!silhouetteOnly) {
        ctx.beginPath();
        ctx.moveTo(-8, -136);
        ctx.quadraticCurveTo(10 + billow * 0.45, -78, -10, -24);
        ctx.lineTo(14, -24);
        ctx.quadraticCurveTo(28 + billow * 0.5, -78, 8, -124);
        ctx.closePath();
        ctx.fillStyle = "rgba(23, 20, 38, 0.26)";
        ctx.fill();
      }

      // Forward jib sail (paper flash)
      ctx.beginPath();
      ctx.moveTo(4, -124);
      ctx.quadraticCurveTo(78 + billow * 0.9, -76, 128, -32);
      ctx.lineTo(66, -24);
      ctx.quadraticCurveTo(46, -68, 4, -124);
      ctx.closePath();
      ctx.fillStyle = silhouetteOnly ? c.ink : c.paper;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Bowsprit spear
      ctx.strokeStyle = silhouetteOnly ? c.ink : outlineColor;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(86, -16);
      ctx.lineTo(148, -38);
      ctx.stroke();

      // Sculpted sweeping hull body
      ctx.beginPath();
      ctx.moveTo(-116, -24);
      ctx.lineTo(-92, -24);
      ctx.lineTo(-82, -34);
      ctx.lineTo(-42, -34);
      ctx.lineTo(-34, -14);
      ctx.lineTo(62, -14);
      ctx.lineTo(116, -28);
      ctx.quadraticCurveTo(104, 16, 70, 28);
      ctx.lineTo(-94, 28);
      ctx.lineTo(-116, -24);
      ctx.closePath();
      ctx.fillStyle = silhouetteOnly ? c.ink : c.navy;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 3.0;
      ctx.stroke();

      // Crisp waterline accent stripe
      if (!silhouetteOnly) {
        ctx.strokeStyle = c.teal;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-104, 4);
        ctx.lineTo(94, 4);
        ctx.stroke();

        ctx.strokeStyle = c.paper;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-100, 12);
        ctx.lineTo(86, 12);
        ctx.stroke();
      }

      // Dynamic bow spray fan bursting off the prow
      const sprayS = 0.8 + Math.sin(t * 20) * 0.25;
      ctx.fillStyle = c.paper;
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(72, 22);
      ctx.lineTo(108, 4 - 22 * sprayS);
      ctx.lineTo(96, 14);
      ctx.lineTo(132 + 12 * sprayS, -2 - 14 * sprayS);
      ctx.lineTo(108, 22);
      ctx.lineTo(146, 18);
      ctx.lineTo(84, 30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    /** SHOT 1 — Wide high-speed storm dash */
    function renderShotWide(c: ReturnType<typeof colors>, localT: number, p: number) {
      if (!ctx) return;
      ctx.fillStyle = c.sky;
      ctx.fillRect(0, 0, width, height);

      // Diagonal bold geometric sky slash (graphic poster energy)
      ctx.fillStyle = c.navy;
      ctx.beginPath();
      ctx.moveTo(width * 0.56, 0);
      ctx.lineTo(width, 0);
      ctx.lineTo(width, height);
      ctx.lineTo(width * 0.34, height);
      ctx.closePath();
      ctx.fill();

      // Accent teal rising sun disc
      const discR = Math.min(width, height) * 0.24;
      ctx.beginPath();
      ctx.arc(width * 0.64, height * 0.42, discR, 0, Math.PI * 2);
      ctx.fillStyle = c.purple;
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(width * 0.64, height * 0.42, discR + 12, -0.4, 2.2);
      ctx.stroke();

      drawSpeedLines(c, localT, -12, 0.55);

      // Back swells
      drawWaveBand(c, height * 0.68, 16, 0.014, localT * 7.5, c.navyDeep, c.line, 2.2);

      // Ship rocketing across center with aggressive pitch & bob
      const shipX = width * (0.40 + p * 0.14);
      const shipY = height * 0.64 + Math.sin(localT * 11) * 9;
      const pitch = -0.07 + Math.sin(localT * 9.5) * 0.04;
      ctx.save();
      ctx.translate(shipX, shipY);
      ctx.rotate(pitch);
      const sc = Math.min(width / 460, height / 310) * 1.05;
      drawShipSide(c, localT, sc, dark ? c.paper : c.ink, false);
      ctx.restore();

      // Foreground tearing waves
      drawWaveBand(c, height * 0.78, 22, 0.018, localT * 11.5 + 1.2, c.teal, c.ink, 2.8, c.paper);
      drawWaveBand(c, height * 0.89, 18, 0.022, localT * 15.2 + 2.5, c.navyDeep, c.paper, 2.0);
    }

    /** SHOT 2 — Dramatic low-angle prow slam & graphic splash explosion */
    function renderShotImpact(c: ReturnType<typeof colors>, localT: number, p: number) {
      if (!ctx) return;
      // Sharp impact flash frame at start of cut
      if (p < 0.045) {
        ctx.fillStyle = c.paper;
        ctx.fillRect(0, 0, width, height);
        return;
      }

      const shakeX = Math.sin(localT * 68) * (1 - p) * 7;
      const shakeY = Math.cos(localT * 54) * (1 - p) * 5;

      ctx.save();
      ctx.translate(shakeX, shakeY);
      ctx.fillStyle = c.navyDeep;
      ctx.fillRect(-20, -20, width + 40, height + 40);

      // Dramatic angled teal lightning panel behind bow
      ctx.fillStyle = c.teal;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.14);
      ctx.lineTo(width, height * 0.42);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      // Radial impact speed lines from collision point
      const cx = width * 0.62;
      const cy = height * 0.64;
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * Math.PI * 2 + localT * 0.15;
        const inner = 48 + (i % 3) * 26 + p * 22;
        const outer = Math.max(width, height) * 0.9;
        ctx.strokeStyle = i % 5 === 0 ? c.purpleBright : i % 2 === 0 ? c.paper : c.ink;
        ctx.lineWidth = i % 4 === 0 ? 3.0 : 1.3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
        ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
        ctx.stroke();
      }

      // Close-up tilted bow blade slamming forward
      ctx.save();
      ctx.translate(width * 0.28 + p * 48, height * 0.56 - p * 14);
      ctx.rotate(-0.24 + Math.sin(localT * 18) * 0.03);
      const s = Math.min(width, height) / 210;
      ctx.scale(s, s);

      // Huge jib sail tearing across top-left
      ctx.beginPath();
      ctx.moveTo(-120, -180);
      ctx.quadraticCurveTo(40, -100, 145, -18);
      ctx.lineTo(-120, -10);
      ctx.closePath();
      ctx.fillStyle = c.purple;
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Heavy prow hull
      ctx.beginPath();
      ctx.moveTo(-190, -24);
      ctx.lineTo(96, -24);
      ctx.quadraticCurveTo(72, 62, -26, 98);
      ctx.lineTo(-190, 98);
      ctx.closePath();
      ctx.fillStyle = c.ink;
      ctx.fill();
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 3.8;
      ctx.stroke();

      // Steel bowsprit needle punching into the frame
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(70, -18);
      ctx.lineTo(210, -68);
      ctx.stroke();
      ctx.strokeStyle = c.teal;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(78, 8);
      ctx.lineTo(-185, 8);
      ctx.stroke();
      ctx.restore();

      // Explosive angular spray shards bursting outward
      for (const sh of SHARDS) {
        const life = ((p * 1.45 - sh.delay) + 1) % 1;
        const dist = 34 + life * Math.min(width, height) * sh.speed * 0.85;
        const sx = cx + Math.cos(sh.angle) * dist;
        const sy = cy + Math.sin(sh.angle) * dist;
        const sz = sh.size * (1 - life * 0.45);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sh.angle);
        ctx.beginPath();
        ctx.moveTo(-sz * sh.stretch, 0);
        ctx.lineTo(sz * 0.5, -sz * 0.6);
        ctx.lineTo(sz * sh.stretch, 0);
        ctx.lineTo(sz * 0.5, sz * 0.6);
        ctx.closePath();
        ctx.fillStyle = sh.size > 13 ? c.paper : c.ink;
        ctx.fill();
        ctx.strokeStyle = c.paper;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }

      // Curled cresting foreground wave hook
      ctx.beginPath();
      ctx.moveTo(width * 0.52, height + 10);
      ctx.quadraticCurveTo(width * 0.54, height * 0.42, width * 0.86, height * 0.34);
      ctx.quadraticCurveTo(width * 0.72, height * 0.52, width * 0.98, height * 0.56);
      ctx.lineTo(width + 20, height + 20);
      ctx.closePath();
      ctx.fillStyle = c.paper;
      ctx.fill();
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.restore();
    }

    /** SHOT 3 — Overhead kinetic wake surge */
    function renderShotTopDown(c: ReturnType<typeof colors>, localT: number, p: number) {
      if (!ctx) return;
      ctx.fillStyle = c.navy;
      ctx.fillRect(0, 0, width, height);

      // Sweeping diagonal water stripes rushing downward-left
      const stripeStep = 54;
      const offset = (localT * 440) % stripeStep;
      ctx.strokeStyle = "rgba(59, 176, 196, 0.22)";
      ctx.lineWidth = 2;
      for (let x = -height; x < width + height; x += stripeStep) {
        ctx.beginPath();
        ctx.moveTo(x - offset, 0);
        ctx.lineTo(x - offset + height * 0.42, height);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(width * 0.52, height * 0.50);
      ctx.rotate(-0.42 + Math.sin(localT * 6) * 0.04);

      // Razor double V-wake foam trails
      const spread = 0.55 + p * 0.14;
      for (let w = 0; w < 2; w++) {
        const s = w === 0 ? 1 : 0.62;
        ctx.strokeStyle = w === 0 ? c.paper : c.teal;
        ctx.lineWidth = w === 0 ? 6 : 3;
        ctx.beginPath();
        ctx.moveTo(108, 0);
        ctx.quadraticCurveTo(-20, -68 * spread * s, -360, -180 * spread * s);
        ctx.moveTo(108, 0);
        ctx.quadraticCurveTo(-20, 68 * spread * s, -360, 180 * spread * s);
        ctx.stroke();
      }

      // Top-down ship hull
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

      // Overhead billowing crescent sails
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

      // Mast cap dot
      ctx.beginPath();
      ctx.arc(16, 0, 6, 0, Math.PI * 2);
      ctx.fillStyle = c.paper;
      ctx.fill();
      ctx.restore();

      drawSpeedLines(c, localT, 34, 0.35);
    }

    /** SHOT 4 — Stark backlit horizon silhouette break */
    function renderShotHorizon(c: ReturnType<typeof colors>, localT: number, p: number) {
      if (!ctx) return;
      ctx.fillStyle = dark ? c.paper : c.ink;
      ctx.fillRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.48;
      const r = Math.min(width, height) * (0.31 + Math.sin(p * Math.PI) * 0.03);

      // Bold solid sun/moon ring
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = c.teal;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
      ctx.fillStyle = c.purple;
      ctx.fill();

      // Sharp radial horizon beams
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(localT * 0.45);
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        ctx.strokeStyle = dark ? c.ink : c.paper;
        ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.0;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * (r + 12), Math.sin(ang) * (r + 12));
        ctx.lineTo(Math.cos(ang) * (r + 80), Math.sin(ang) * (r + 80));
        ctx.stroke();
      }
      ctx.restore();

      // High-contrast leaping ship silhouette
      ctx.save();
      ctx.translate(width * (0.36 + p * 0.24), height * 0.62 - Math.sin(p * Math.PI) * 18);
      ctx.rotate(-0.14 + p * 0.16);
      const sc = Math.min(width / 470, height / 310) * 1.12;
      drawShipSide(c, localT, sc, c.paper, true);
      ctx.restore();

      drawWaveBand(c, height * 0.74, 24, 0.015, localT * 10.5, dark ? c.ink : c.navyDeep, c.paper, 3.0);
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
        elapsed = shotOverrideRef.current * SHOT_DURATION + 0.35;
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
      if (shotIdx === 0) renderShotWide(c, elapsed, progress);
      else if (shotIdx === 1) renderShotImpact(c, elapsed, progress);
      else if (shotIdx === 2) renderShotTopDown(c, elapsed, progress);
      else renderShotHorizon(c, elapsed, progress);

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
      className={`relative border overflow-hidden select-none ${className}`}
      style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--bg)" }}
      aria-label="Animated ship motion graphic reel"
    >
      <canvas
        ref={canvasRef}
        onClick={() => setPlaying((p) => !p)}
        className="block w-full h-full cursor-pointer"
      />

      {/* Minimal reel controls — no cheesy labels */}
      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {[0, 1, 2, 3].map((idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Jump to cut ${idx + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                shotOverrideRef.current = idx;
                setActiveShot(idx);
              }}
              className="h-1.5 transition-all cursor-pointer"
              style={{
                width: activeShot === idx ? "24px" : "10px",
                backgroundColor: activeShot === idx ? "#3bb0c4" : "rgba(246, 243, 234, 0.55)",
                border: "1px solid #171426",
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
          className="pointer-events-auto font-mono-data text-[10px] px-2 py-0.5 cursor-pointer"
          style={{
            backgroundColor: "#171426",
            color: "#f6f3ea",
            border: "1px solid #f6f3ea",
          }}
        >
          {playing ? "Pause" : "Play"}
        </button>
      </div>
    </div>
  );
}
