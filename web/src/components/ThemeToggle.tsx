"use client";

import { useEffect, useState } from "react";
import { IconMoon, IconSun } from "./Icons";

export function ThemeToggle() {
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
      className="press-btn inline-flex items-center justify-center w-7 h-7 border cursor-pointer shrink-0"
      style={{
        borderColor: "var(--rule)",
        color: "var(--fg-muted)",
        backgroundColor: "transparent",
      }}
    >
      {dark ? <IconSun size={13} /> : <IconMoon size={13} />}
    </button>
  );
}
