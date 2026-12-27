"use client";

import { useEffect, useRef } from "react";

/**
 * Quiet Maritime Atmosphere Backdrop ("Open-Sea Wind Motes & Chart Stars").
 * Whisper-subtle drifting ink/teal/purple motes and tiny diamond chart stars
 * across the open canvas — ties the calm UI directly to ShipActionMotion.tsx
 * without competing with text. Zero gradients, zero blur, zero emoji.
 * Pauses when hidden and honors prefers-reduced-motion.
 */
interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  kind: "dot" | "diamond" | "dash";
  hue: "base" | "teal" | "purple";
  alpha: number;
}

export function InkChartCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = mq.matches;
    let dark = document.documentElement.classList.contains("dark");
    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let lastTs = performance.now();

    // Deterministic gentle pseudo-random field (zero Math.random flicker)
    const count = 46;
    const motes: Mote[] = Array.from({ length: count }, (_, i) => {
      const seed = (i * 9301 + 49297) % 233280;
      const s2 = (seed * 9301 + 49297) % 233280;
      return {
        x: (seed % 1000) / 1000,
        y: (s2 % 1000) / 1000,
        vx: 0.0055 + ((i * 7) % 10) * 0.0012, // gentle rightward breeze matching ship!
        vy: -0.0018 + ((i * 11) % 7) * 0.0005,
        r: i % 9 === 0 ? 2.4 : i % 4 === 0 ? 1.6 : 1.15,
        kind: i % 13 === 0 ? "diamond" : i % 7 === 0 ? "dash" : "dot",
        hue: i % 8 === 0 ? "teal" : i % 11 === 0 ? "purple" : "base",
        alpha: 0.10 + ((i * 13) % 16) / 100,
      };
    });

    function resize() {
      if (!canvas || !ctx) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(nowTs: number) {
      if (!ctx) return;
      const dt = Math.min((nowTs - lastTs) / 1000, 0.05);
      lastTs = nowTs;

      ctx.clearRect(0, 0, width, height);

      for (const m of motes) {
        if (!reduced) {
          m.x = (m.x + m.vx * dt) % 1.04;
          m.y = (m.y + m.vy * dt + 1.04) % 1.04;
        }
        const px = (m.x - 0.02) * width;
        const py = (m.y - 0.02) * height;

        let color: string;
        if (m.hue === "teal") {
          color = dark ? `rgba(59, 176, 196, ${Math.min(0.32, m.alpha * 1.4)})` : `rgba(24, 107, 122, ${m.alpha * 1.1})`;
        } else if (m.hue === "purple") {
          color = dark ? `rgba(182, 124, 224, ${Math.min(0.28, m.alpha * 1.3)})` : `rgba(138, 61, 184, ${m.alpha})`;
        } else {
          color = dark ? `rgba(246, 243, 234, ${m.alpha * 0.85})` : `rgba(36, 35, 90, ${m.alpha * 0.7})`;
        }

        ctx.fillStyle = color;
        ctx.strokeStyle = color;

        if (m.kind === "diamond") {
          const s = m.r * 1.35;
          ctx.beginPath();
          ctx.moveTo(px, py - s);
          ctx.lineTo(px + s, py);
          ctx.lineTo(px, py + s);
          ctx.lineTo(px - s, py);
          ctx.closePath();
          ctx.fill();
        } else if (m.kind === "dash") {
          ctx.lineWidth = 1.1;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(px - m.r * 2.2, py);
          ctx.lineTo(px + m.r * 2.2, py - 0.5);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(px, py, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function loop(ts: number) {
      draw(ts);
      if (!reduced && !document.hidden) {
        raf = window.requestAnimationFrame(loop);
      }
    }

    const onVis = () => {
      if (!document.hidden && !reduced) {
        lastTs = performance.now();
        window.cancelAnimationFrame(raf);
        raf = window.requestAnimationFrame(loop);
      }
    };
    const onReduced = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      window.cancelAnimationFrame(raf);
      draw(performance.now());
      if (!reduced) raf = window.requestAnimationFrame(loop);
    };
    const themeObs = new MutationObserver(() => {
      dark = document.documentElement.classList.contains("dark");
      if (reduced) draw(performance.now());
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    resize();
    if (reduced) draw(performance.now());
    else raf = window.requestAnimationFrame(loop);

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    mq.addEventListener("change", onReduced);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      mq.removeEventListener("change", onReduced);
      themeObs.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 block"
    />
  );
}
