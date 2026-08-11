"use client";

import { useEffect, useState } from "react";
import { Sun, Moon } from "@/components/Icons";

export default function ThemeToggle() {
  // Starts null so we render nothing until we've checked the actual
  // class on <html> (set by the inline script in layout.tsx before
  // hydration) — avoids a mismatch flash between server and client.
  const [isDark, setIsDark] = useState<boolean | null>(null);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !document.documentElement.classList.contains("dark");

    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("aarvya-theme", next ? "dark" : "light");
    setIsDark(next);
  }

  if (isDark === null) {
    return <div className="h-12 w-12" aria-hidden="true" />;
  }

  return (
    <button
      onClick={toggle}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
      className="flex h-12 w-12 items-center justify-center rounded-full border border-[#0B3C8C]/70 text-[#0B3C8C] transition hover:border-[#0B3C8C] hover:bg-blue-50 dark:border-gray-600 dark:text-gray-200 dark:hover:border-gray-400 dark:hover:bg-white/10"
    >
      {isDark ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}
