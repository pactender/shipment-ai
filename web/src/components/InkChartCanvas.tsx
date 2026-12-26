"use client";

import { useEffect, useRef } from "react";

/**
 * Hand-inked procedural cartographic wave & drafting-contour backdrop.
 * Drawn live on a DPR-scaled HTML5 canvas with delicate solid hairline strokes:
 *   - Flowing harmonic engraving curves (woodblock/hydrographic chart rhythm)
 *   - Subtle azimuth bearing arcs + fine vernier tick marks along the right margin
 *   - Gentle pointer parallax (clamped, smooth lerp)
 *   - Adapts instantly to Light (#f6f3ea) / Dark (#171426) modes
 *   - Strictly honors prefers-reduced-motion (draws one crisp static plate)
 *   - Zero gradients, zero blur, zero amber, zero sparkles
 */
export function InkChartCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = mq.matches;
    let raf = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    // Smoothed pointer position (0..1)
    let targetX = 0.72;
    let targetY = 0.36;
    let curX = targetX;
    let curY = targetY;
    let dark = document.documentElement.classList.contains("dark");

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

    function palette() {
      if (dark) {
        return {
          ink: "rgba(246, 243, 234, 0.085)",
          inkFaint: "rgba(246, 243, 234, 0.045)",
          teal: "rgba(59, 176, 196, 0.16)",
          purple: "rgba(182, 124, 224, 0.13)",
          blue: "rgba(111, 163, 242, 0.11)",
        };
      }
      return {
        ink: "rgba(36, 35, 90, 0.095)",
        inkFaint: "rgba(36, 35, 90, 0.045)",
        teal: "rgba(24, 107, 122, 0.14)",
        purple: "rgba(138, 61, 184, 0.105)",
        blue: "rgba(45, 99, 196, 0.085)",
      };
    }

    function drawFrame(timeMs: number) {
      if (!ctx) return;
      const t = timeMs * 0.00028;
      // Smooth lerp toward pointer
      curX += (targetX - curX) * 0.045;
      curY += (targetY - curY) * 0.045;
      const px = (curX - 0.5) * 18;
      const py = (curY - 0.5) * 12;

      ctx.clearRect(0, 0, width, height);
      const pal = palette();

      // 1) Subtle drafting registration hairlines (left + right margins)
      ctx.strokeStyle = pal.inkFaint;
      ctx.lineWidth = 1;
      const leftMargin = Math.max(18, Math.min(56, width * 0.045));
      const rightMargin = width - leftMargin;
      ctx.beginPath();
      ctx.moveTo(leftMargin + 0.5, 0);
      ctx.lineTo(leftMargin + 0.5, height);
      ctx.moveTo(rightMargin + 0.5, 0);
      ctx.lineTo(rightMargin + 0.5, height);
      ctx.stroke();

      // Fine vernier scale ticks along right margin (hand-engraved ruler)
      ctx.strokeStyle = pal.ink;
      const tickStep = 14;
      ctx.beginPath();
      for (let y = 72; y < height - 32; y += tickStep) {
        const idx = Math.round((y - 72) / tickStep);
        const len = idx % 10 === 0 ? 11 : idx % 5 === 0 ? 7 : 3.5;
        ctx.moveTo(rightMargin - len, y + 0.5);
        ctx.lineTo(rightMargin, y + 0.5);
      }
      ctx.stroke();

      // 2) Flowing hydrographic contour / engraving curves across lower-middle field
      const waveCount = 11;
      const stepX = Math.max(14, Math.floor(width / 64));
      for (let w = 0; w < waveCount; w++) {
        const ratio = w / (waveCount - 1);
        const baseY = height * (0.58 + ratio * 0.36) + py * (0.25 + ratio * 0.55);
        const amp1 = 10 + Math.sin(ratio * Math.PI) * 20;
        const amp2 = 5 + ratio * 7;
        const freq1 = 0.0046 + w * 0.00028;
        const freq2 = 0.0112 - w * 0.00032;
        const phase = t * (1.1 + w * 0.14) + w * 0.55 + px * 0.008;

        ctx.lineWidth = w === 2 || w === 6 ? 1.15 : 0.75;
        if (w === 2) {
          ctx.strokeStyle = pal.teal;
        } else if (w === 6) {
          ctx.strokeStyle = pal.purple;
        } else if (w === 9) {
          ctx.strokeStyle = pal.blue;
        } else {
          ctx.strokeStyle = w % 2 === 0 ? pal.ink : pal.inkFaint;
        }

        ctx.beginPath();
        for (let x = -16; x <= width + 16; x += stepX) {
          const ridge =
            Math.sin(x * freq1 + phase) * amp1 +
            Math.cos(x * freq2 - phase * 0.75) * amp2 +
            Math.sin(x * 0.0018 + w * 0.4 + t * 0.4) * 14;
          const y = baseY + ridge;
          if (x === -16) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Delicate engraving cross-ticks along the two primary curves (hand-drawn depth feel)
        if (w === 2 || w === 6) {
          ctx.beginPath();
          for (let x = 24; x < width - 24; x += 56) {
            const ridge =
              Math.sin(x * freq1 + phase) * amp1 +
              Math.cos(x * freq2 - phase * 0.75) * amp2 +
              Math.sin(x * 0.0018 + w * 0.4 + t * 0.4) * 14;
            const y = baseY + ridge;
            ctx.moveTo(x, y - 3.5);
            ctx.lineTo(x, y + 3.5);
          }
          ctx.stroke();
        }
      }

      // 3) Asymmetric hand-drafted azimuth compass in upper-right space
      const cx = width * 0.8 + px * 0.65;
      const cy = height * 0.28 + py * 0.65;
      const rOuter = Math.min(width, height) * 0.24;

      if (rOuter > 90) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * 0.18);

        // Outer hairline ring
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 0.85;
        ctx.setLineDash([4, 9]);
        ctx.beginPath();
        ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Mid teal arc
        ctx.strokeStyle = pal.teal;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(0, 0, rOuter * 0.74, -Math.PI * 0.35, Math.PI * 0.85);
        ctx.stroke();

        // Inner purple arc
        ctx.strokeStyle = pal.purple;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(0, 0, rOuter * 0.52, Math.PI * 0.15, Math.PI * 1.45);
        ctx.stroke();

        // Degree ticks around outer ring
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let i = 0; i < 36; i++) {
          const ang = (i / 36) * Math.PI * 2;
          const len = i % 9 === 0 ? 12 : i % 3 === 0 ? 7 : 3.5;
          ctx.moveTo(Math.cos(ang) * (rOuter - len), Math.sin(ang) * (rOuter - len));
          ctx.lineTo(Math.cos(ang) * rOuter, Math.sin(ang) * rOuter);
        }
        ctx.stroke();

        // Crosshair axes
        ctx.strokeStyle = pal.inkFaint;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-rOuter - 18, 0);
        ctx.lineTo(rOuter + 18, 0);
        ctx.moveTo(0, -rOuter - 18);
        ctx.lineTo(0, rOuter + 18);
        ctx.stroke();

        ctx.restore();
      }
    }

    function loop(ts: number) {
      drawFrame(ts);
      if (!reduced && !document.hidden) {
        raf = window.requestAnimationFrame(loop);
      }
    }

    function onPointer(e: PointerEvent) {
      if (width > 0 && height > 0) {
        targetX = e.clientX / width;
        targetY = e.clientY / height;
      }
    }

    function onVisibility() {
      if (!document.hidden && !reduced) {
        window.cancelAnimationFrame(raf);
        raf = window.requestAnimationFrame(loop);
      }
    }

    function onReducedChange(e: MediaQueryListEvent) {
      reduced = e.matches;
      window.cancelAnimationFrame(raf);
      if (reduced) drawFrame(0);
      else raf = window.requestAnimationFrame(loop);
    }

    const themeObs = new MutationObserver(() => {
      dark = document.documentElement.classList.contains("dark");
      if (reduced) drawFrame(0);
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    resize();
    if (reduced) drawFrame(0);
    else raf = window.requestAnimationFrame(loop);

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    mq.addEventListener("change", onReducedChange);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
      mq.removeEventListener("change", onReducedChange);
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
