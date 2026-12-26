"use client";

import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("shipment-theme", next ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="press-btn font-mono-data text-[11px] px-2 py-0.5 border cursor-pointer"
      style={{
        borderColor: "var(--rule)",
        color: "var(--fg-muted)",
        backgroundColor: "transparent",
      }}
    >
      {dark ? "Light" : "Dark"}
    </button>
  );
}
