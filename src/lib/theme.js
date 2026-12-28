"use client";

import { useCallback, useEffect, useState } from "react";

const THEME_KEY = "zd_theme";

function getInitialTheme() {
  if (typeof window === "undefined") return "light";
  // The inline script in layout.jsx has already applied .dark to <html> before
  // React hydrates. Read from the DOM so the first client render matches what the
  // server rendered (avoiding a hydration mismatch / React error #418).
  try {
    if (document.documentElement.classList.contains("dark")) return "dark";
  } catch {
    // ignore
  }
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // ignore
  }
  // Fall back to the system preference on first visit.
  if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

/**
 * Theme state hook (#2). Toggles a `.dark` class on <html> and persists the choice.
 * Renders nothing itself — components call useTheme() to read/toggle the theme.
 */
export function useTheme() {
  const [theme, setTheme] = useState(getInitialTheme);

  // Apply the class to <html> whenever the theme changes.
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  }, []);

  return { theme, isDark: theme === "dark", toggleTheme, setTheme };
}
