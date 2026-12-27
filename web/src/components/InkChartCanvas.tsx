"use client";

import { useEffect, useRef } from "react";

/**
 * Custom Procedural Motion Graphics Backdrop — "Probability Loom & Drafting Plate".
 * Original editorial technical-monograph art rendered on a DPR-scaled HTML5 canvas:
 *   1. Calibrated margin hairlines & vernier ruler ticks (shifts gently with scroll)
 *   2. Flowing multi-harmonic contour ribbons across the lower field (softmax horizon)
 *   3. Subtle cubic Bezier attention arcs with traveling flat ink beads
 *   4. Rotating azimuth compass dial with live pointer-coupled bearing coordinates
 * Strictly flat solid strokes (no gradients, no blur, no amber, no sparkles, no emoji).
 * Pauses automatically when hidden and honors prefers-reduced-motion.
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

    let targetX = 0.72;
    let targetY = 0.34;
    let curX = targetX;
    let curY = targetY;
    let scrollTarget = window.scrollY || 0;
    let scrollCur = scrollTarget;
    let dark = document.documentElement.classList.contains("dark");

    // Fixed architectural anchor pairs for subtle attention arcs (normalized 0..1)
    const arcs = [
      { ax: 0.08, ay: 0.24, bx: 0.32, by: 0.14, cx: 0.2, cy: 0.06, speed: 0.11, phase: 0.1, color: "teal" as const },
      { ax: 0.14, ay: 0.42, bx: 0.44, by: 0.26, cx: 0.28, cy: 0.48, speed: 0.085, phase: 0.55, color: "purple" as const },
      { ax: 0.62, ay: 0.18, bx: 0.9, by: 0.38, cx: 0.78, cy: 0.08, speed: 0.095, phase: 0.32, color: "blue" as const },
      { ax: 0.58, ay: 0.46, bx: 0.88, by: 0.58, cx: 0.74, cy: 0.34, speed: 0.075, phase: 0.78, color: "teal" as const },
      { ax: 0.06, ay: 0.7, bx: 0.34, by: 0.6, cx: 0.18, cy: 0.82, speed: 0.09, phase: 0.2, color: "purple" as const },
    ];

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
          inkFaint: "rgba(246, 243, 234, 0.04)",
          inkLabel: "rgba(202, 196, 216, 0.26)",
          teal: "rgba(59, 176, 196, 0.20)",
          tealSolid: "rgba(59, 176, 196, 0.48)",
          purple: "rgba(182, 124, 224, 0.16)",
          purpleSolid: "rgba(182, 124, 224, 0.44)",
          blue: "rgba(111, 163, 242, 0.14)",
          blueSolid: "rgba(111, 163, 242, 0.40)",
        };
      }
      return {
        ink: "rgba(36, 35, 90, 0.095)",
        inkFaint: "rgba(36, 35, 90, 0.042)",
        inkLabel: "rgba(36, 35, 90, 0.28)",
        teal: "rgba(24, 107, 122, 0.15)",
        tealSolid: "rgba(24, 107, 122, 0.42)",
        purple: "rgba(138, 61, 184, 0.12)",
        purpleSolid: "rgba(138, 61, 184, 0.36)",
        blue: "rgba(45, 99, 196, 0.11)",
        blueSolid: "rgba(45, 99, 196, 0.36)",
      };
    }

    function quadPoint(
      p0x: number,
      p0y: number,
      cx: number,
      cy: number,
      p1x: number,
      p1y: number,
      u: number,
    ): [number, number] {
      const m = 1 - u;
      return [m * m * p0x + 2 * m * u * cx + u * u * p1x, m * m * p0y + 2 * m * u * cy + u * u * p1y];
    }

    function drawFrame(timeMs: number) {
      if (!ctx) return;
      const t = timeMs * 0.00028;

      curX += (targetX - curX) * 0.05;
      curY += (targetY - curY) * 0.05;
      scrollCur += (scrollTarget - scrollCur) * 0.08;

      const px = (curX - 0.5) * 20;
      const py = (curY - 0.5) * 14;
      const sy = -(scrollCur * 0.04) % height;

      ctx.clearRect(0, 0, width, height);
      const pal = palette();

      // 1) Drafting registration rails & moving vernier ticks
      const margin = Math.max(18, Math.min(54, width * 0.04));
      const rightRail = width - margin;

      ctx.strokeStyle = pal.inkFaint;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(margin + 0.5, 0);
      ctx.lineTo(margin + 0.5, height);
      ctx.moveTo(rightRail + 0.5, 0);
      ctx.lineTo(rightRail + 0.5, height);
      ctx.stroke();

      // Subtle architectural crosshairs on a quiet sparse grid
      const gridStep = 128;
      ctx.strokeStyle = pal.inkFaint;
      ctx.beginPath();
      for (let gx = margin + gridStep; gx < rightRail - 24; gx += gridStep) {
        for (let gy = 96 + (sy % gridStep); gy < height - 24; gy += gridStep) {
          ctx.moveTo(gx - 3.5, gy + 0.5);
          ctx.lineTo(gx + 3.5, gy + 0.5);
          ctx.moveTo(gx + 0.5, gy - 3.5);
          ctx.lineTo(gx + 0.5, gy + 3.5);
        }
      }
      ctx.stroke();

      // Vernier ruler along right rail
      ctx.strokeStyle = pal.ink;
      const tickStep = 14;
      const offsetTicks = ((scrollCur * 0.12) % (tickStep * 10));
      ctx.beginPath();
      for (let y = 64 - offsetTicks; y < height - 24; y += tickStep) {
        if (y < 52) continue;
        const idx = Math.abs(Math.round((y + offsetTicks - 64) / tickStep));
        const len = idx % 10 === 0 ? 11 : idx % 5 === 0 ? 6.5 : 3;
        ctx.moveTo(rightRail - len, y + 0.5);
        ctx.lineTo(rightRail, y + 0.5);
      }
      ctx.stroke();

      // 2) Flowing harmonic contour ribbons (softmax probability landscape)
      const waveCount = 12;
      const stepX = Math.max(14, Math.floor(width / 66));
      for (let w = 0; w < waveCount; w++) {
        const ratio = w / (waveCount - 1);
        const baseY = height * (0.55 + ratio * 0.4) + py * (0.2 + ratio * 0.55) + sy * (0.18 + ratio * 0.12);
        const amp1 = 11 + Math.sin(ratio * Math.PI) * 24;
        const amp2 = 5 + ratio * 8;
        const freq1 = 0.0044 + w * 0.00024;
        const freq2 = 0.0108 - w * 0.00028;
        const phase = t * (1.05 + w * 0.13) + w * 0.52 + px * 0.009;

        ctx.lineWidth = w === 2 || w === 6 ? 1.2 : 0.75;
        if (w === 2) ctx.strokeStyle = pal.teal;
        else if (w === 6) ctx.strokeStyle = pal.purple;
        else if (w === 9) ctx.strokeStyle = pal.blue;
        else ctx.strokeStyle = w % 2 === 0 ? pal.ink : pal.inkFaint;

        ctx.beginPath();
        for (let x = -16; x <= width + 16; x += stepX) {
          const ridge =
            Math.sin(x * freq1 + phase) * amp1 +
            Math.cos(x * freq2 - phase * 0.72) * amp2 +
            Math.sin(x * 0.0017 + w * 0.45 + t * 0.35) * 16;
          const y = baseY + ridge;
          if (x === -16) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Fine vertical calibration ticks on the two primary ribbons
        if (w === 2 || w === 6) {
          ctx.beginPath();
          for (let x = 28; x < width - 28; x += 64) {
            const ridge =
              Math.sin(x * freq1 + phase) * amp1 +
              Math.cos(x * freq2 - phase * 0.72) * amp2 +
              Math.sin(x * 0.0017 + w * 0.45 + t * 0.35) * 16;
            const y = baseY + ridge;
            ctx.moveTo(x, y - 3.5);
            ctx.lineTo(x, y + 3.5);
          }
          ctx.stroke();
        }
      }

      // 3) Attention-arc loom with traveling ink beads (token flow motif)
      for (const a of arcs) {
        const p0x = a.ax * width + px * 0.3;
        const p0y = a.ay * height + py * 0.25 + sy * 0.14;
        const p1x = a.bx * width + px * 0.45;
        const p1y = a.by * height + py * 0.3 + sy * 0.14;
        const cpx = a.cx * width + px * 0.2 + Math.sin(t * 0.9 + a.phase * 6) * 14;
        const cpy = a.cy * height + py * 0.2 + Math.cos(t * 0.8 + a.phase * 6) * 12 + sy * 0.14;

        ctx.strokeStyle = a.color === "teal" ? pal.teal : a.color === "purple" ? pal.purple : pal.blue;
        ctx.lineWidth = 0.9;
        ctx.setLineDash([3, 7]);
        ctx.beginPath();
        ctx.moveTo(p0x, p0y);
        ctx.quadraticCurveTo(cpx, cpy, p1x, p1y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Tiny solid anchor nodes
        const solid = a.color === "teal" ? pal.tealSolid : a.color === "purple" ? pal.purpleSolid : pal.blueSolid;
        ctx.fillStyle = solid;
        ctx.beginPath();
        ctx.arc(p0x, p0y, 1.75, 0, Math.PI * 2);
        ctx.arc(p1x, p1y, 1.75, 0, Math.PI * 2);
        ctx.fill();

        // Smooth traveling ink bead along curve
        const u = reduced ? a.phase : (t * a.speed * 10 + a.phase) % 1;
        const [bx, by] = quadPoint(p0x, p0y, cpx, cpy, p1x, p1y, u);
        ctx.beginPath();
        ctx.arc(bx, by, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4) Asymmetric drafting compass in upper-right with calibrated coordinates
      const cx = width * 0.81 + px * 0.7;
      const cy = height * 0.28 + py * 0.6 + sy * 0.22;
      const rOuter = Math.min(width, height) * 0.22;

      if (rOuter > 82) {
        ctx.save();
        ctx.translate(cx, cy);

        // Outer static crosshair axes
        ctx.strokeStyle = pal.inkFaint;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(-rOuter - 20, 0);
        ctx.lineTo(rOuter + 20, 0);
        ctx.moveTo(0, -rOuter - 20);
        ctx.lineTo(0, rOuter + 20);
        ctx.stroke();

        // Slowly rotating calibrated rings
        ctx.rotate(t * 0.16);

        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 0.85;
        ctx.setLineDash([4, 9]);
        ctx.beginPath();
        ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = pal.teal;
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.arc(0, 0, rOuter * 0.75, -Math.PI * 0.4, Math.PI * 0.78);
        ctx.stroke();

        ctx.strokeStyle = pal.purple;
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.arc(0, 0, rOuter * 0.52, Math.PI * 0.2, Math.PI * 1.48);
        ctx.stroke();

        // Counter-sweep hairline arc
        ctx.strokeStyle = pal.blue;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(0, 0, rOuter * 0.34, -Math.PI * 0.85 - t * 0.24, Math.PI * 0.1 - t * 0.24);
        ctx.stroke();

        // Outer degree ticks
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let i = 0; i < 48; i++) {
          const ang = (i / 48) * Math.PI * 2;
          const len = i % 12 === 0 ? 12 : i % 4 === 0 ? 7 : 3;
          ctx.moveTo(Math.cos(ang) * (rOuter - len), Math.sin(ang) * (rOuter - len));
          ctx.lineTo(Math.cos(ang) * rOuter, Math.sin(ang) * rOuter);
        }
        ctx.stroke();

        ctx.restore();

        // Tiny calibrated monospace bearing label (desktop only)
        if (width >= 768) {
          ctx.font = "10px 'JetBrains Mono', ui-monospace, monospace";
          ctx.fillStyle = pal.inkLabel;
          const pVal = Math.max(0, Math.min(1, curX)).toFixed(2);
          const hVal = (1.2 - Math.abs(curY - 0.5) * 1.4).toFixed(2);
          ctx.fillText(`p(t)=${pVal}  H=${hVal}`, cx - rOuter * 0.48, cy + rOuter + 18);
        }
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

    function onScroll() {
      scrollTarget = window.scrollY || 0;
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
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    mq.addEventListener("change", onReducedChange);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", onScroll);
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
