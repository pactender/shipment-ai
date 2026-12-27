"use client";

import { useEffect, useState } from "react";
import { IconMoon, IconSun } from "./Icons";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !dark;
    const root = document.documentElement;
    root.classList.add("theme-switching");
    setDark(next);
    root.classList.toggle("dark", next);
    try {
      localStorage.setItem("shipment-theme", next ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        root.classList.remove("theme-switching");
      });
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light theme" : "Dark theme"}
      className={`press-btn inline-flex items-center justify-center rounded-full border cursor-pointer shrink-0 ${
        compact ? "w-8 h-8" : "h-8 px-2.5 gap-1.5 text-xs font-medium"
      }`}
      style={{
        borderColor: "var(--rule)",
        color: "var(--fg-muted)",
        backgroundColor: "transparent",
      }}
    >
      {dark ? <IconSun size={14} /> : <IconMoon size={14} />}
      {!compact ? <span className="hidden sm:inline">{dark ? "Light" : "Dark"}</span> : null}
    </button>
  );
}
