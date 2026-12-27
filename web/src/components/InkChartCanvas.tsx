"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Quiet Swiss Drafting Plate backdrop.
 * Renders ultra-subtle calibrated dot matrix, margin registration ticks, and
 * corner crop marks. Intentionally eliminates noisy floating waves or spinning
 * compass graphics behind prose so typography and data stay razor clear.
 * Flat solid strokes only; honors prefers-reduced-motion and dark/light themes.
 */
export function InkChartCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pathname = usePathname();
  const isWorkbench = pathname?.startsWith("/assistant");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = mq.matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let dark = document.documentElement.classList.contains("dark");
    let scrollY = window.scrollY || 0;
    let raf = 0;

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
      draw();
    }

    function draw() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      // Keep the 3-pane workbench totally clean — only subtle corner registration marks
      const dotColor = dark ? "rgba(246, 243, 234, 0.055)" : "rgba(36, 35, 90, 0.065)";
      const railColor = dark ? "rgba(246, 243, 234, 0.075)" : "rgba(36, 35, 90, 0.08)";
      const markColor = dark ? "rgba(59, 176, 196, 0.28)" : "rgba(24, 107, 122, 0.22)";

      if (isWorkbench) return;

      // Subtle architectural dot grid (non-workbench editorial pages only)
      const step = 36;
      const offsetY = reduced ? 0 : -(scrollY * 0.08) % step;
      ctx.fillStyle = dotColor;
      for (let x = 24; x < width - 16; x += step) {
        for (let y = 56 + offsetY; y < height - 16; y += step) {
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Calibrated margin vernier ruler (desktop only)
      if (width >= 900) {
        const rightX = width - 20;
        const tickStep = 16;
        const shift = reduced ? 0 : (scrollY * 0.1) % (tickStep * 5);
        ctx.strokeStyle = railColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let y = 64 - shift; y < height - 24; y += tickStep) {
          if (y < 52) continue;
          const idx = Math.abs(Math.round((y + shift - 64) / tickStep));
          const len = idx % 5 === 0 ? 8 : 3.5;
          ctx.moveTo(rightX - len, y + 0.5);
          ctx.lineTo(rightX, y + 0.5);
        }
        ctx.stroke();

        // Corner registration bracket in lower-left
        ctx.strokeStyle = markColor;
        ctx.beginPath();
        ctx.moveTo(16, height - 28);
        ctx.lineTo(16, height - 16);
        ctx.lineTo(28, height - 16);
        ctx.stroke();
      }
    }

    function onScroll() {
      scrollY = window.scrollY || 0;
      if (reduced || isWorkbench) return;
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(draw);
    }

    function onReducedChange(e: MediaQueryListEvent) {
      reduced = e.matches;
      draw();
    }

    const themeObs = new MutationObserver(() => {
      dark = document.documentElement.classList.contains("dark");
      draw();
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    mq.addEventListener("change", onReducedChange);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      mq.removeEventListener("change", onReducedChange);
      themeObs.disconnect();
    };
  }, [isWorkbench]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 block"
    />
  );
}
