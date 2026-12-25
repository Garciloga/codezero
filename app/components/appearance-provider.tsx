"use client";

import { useEffect } from "react";
import { ACCENTS, PALETTE_FIELDS, contrastRatio, readableForeground, appearanceStorageKey, parseAppearance, resolveDarkMode } from "../../lib/user-appearance";
import { VIVO_CSS_VARIABLES } from "../../lib/vivo-design";
import {timeUntilAppearanceBoundary} from "../../lib/appearance-boundary.mjs";
export const APPEARANCE_EVENT = "codezero-appearance-changed";
export default function AppearanceProvider({ userId, serverPreference }: { userId: string | null; serverPreference?: unknown }) {
  useEffect(() => {
    const key = appearanceStorageKey(userId);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    if (serverPreference) {
      try { localStorage.setItem(key, JSON.stringify(parseAppearance(serverPreference))); } catch {}
    }
    let currentPreference: unknown = null;
    let boundaryTimer: number | undefined;
    function apply() {
      let input: unknown;
      try { input = JSON.parse(localStorage.getItem(key) ?? "null"); } catch { input = null; }
      const preference = parseAppearance(currentPreference ?? input ?? serverPreference);
      const dark = resolveDarkMode(preference.mode, media.matches, new Date().getHours());
      const root = document.documentElement;
      root.dataset.appearance = dark ? "dark" : "light";
      const colors = preference.colors?.[dark ? "dark" : "light"] ?? {};
      root.dataset.customPalette = Object.keys(colors).length ? "true" : "false";
      root.dataset.accent = preference.accent;
      for (const key of Object.keys(PALETTE_FIELDS)) {
        const token = "--vivo-" + key;
        const color = colors[key as keyof typeof colors];
        const fallback = (VIVO_CSS_VARIABLES as Record<string,string>)[token];
        if (color || fallback) root.style.setProperty(token, color || fallback);
        else root.style.removeProperty(token);
      }
      const accent = colors.primary ?? ACCENTS[preference.accent][dark ? "dark" : "light"];
      root.style.setProperty("--vivo-positive-text", readableForeground(colors.positive ?? (dark ? "#73D5BF" : "#0B7567")));
      root.style.setProperty("--user-accent", accent);
      // A user-saved button-text override must not make an action illegible.
      // Guard both light and dark palettes, including Android WebView themes.
      const requestedButtonText = colors["button-text"];
      const buttonText = requestedButtonText && contrastRatio(accent, requestedButtonText) >= 4.5
        ? requestedButtonText : readableForeground(accent);
      root.style.setProperty("--user-accent-foreground", buttonText);
      const chromeColor = getComputedStyle(root).getPropertyValue("--vivo-bg").trim() || (dark ? "#0B1512" : "#F6F5F0");
      document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.setAttribute("content",chromeColor));
    }
    // Only the 08:00/19:00 transitions need a clock-triggered theme update.
    // Repeated 30s palette writes caused unnecessary style recalculation.
    function armBoundary() {
      if(boundaryTimer!==undefined)window.clearTimeout(boundaryTimer);
      boundaryTimer=window.setTimeout(()=>{apply();armBoundary();},timeUntilAppearanceBoundary(new Date()));
    }
    function refresh(){apply();armBoundary();}
    refresh();
    const onPreference = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.detail?.userId !== userId) return;
      currentPreference = event.detail.preference;
      refresh();
    };
    const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) {currentPreference=null;refresh();} };
    window.addEventListener(APPEARANCE_EVENT, onPreference);
    window.addEventListener("storage", onStorage);
    media.addEventListener("change", refresh);
    const resume = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(APPEARANCE_EVENT, onPreference);
      window.removeEventListener("storage", onStorage);
      media.removeEventListener("change", refresh);
      if(boundaryTimer!==undefined)window.clearTimeout(boundaryTimer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, serverPreference]);
  return null;
}

