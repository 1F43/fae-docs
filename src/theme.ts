/** Manages the documentation reader theme. */

import { createThemeSwitch } from "@fae-suite/ui/theme-switch";
import type { ColorTheme } from "@fae-suite/ui";

export function createDocsTheme(host: HTMLElement, base: string, options: {
  onChange?(theme: ColorTheme): void;
  legacyTheme?(): ColorTheme | undefined;
} = {}) {
  const modeKey = "docs:" + base + ":mode";
  const themeRoot = document.documentElement;
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");

  function effectiveTheme(): ColorTheme {
    const mode = themeRoot.dataset.mode;
    if (mode === "light" || mode === "dark") return mode;
    return systemTheme.matches ? "dark" : "light";
  }

  function onThemeChange(theme: ColorTheme) {
    setMode(theme);
    window.dispatchEvent(new Event("docs-mode"));
  }

  const themeSwitch = createThemeSwitch(host, {
    value: effectiveTheme(),
    onChange: onThemeChange,
  });

  function syncThemeSwitch() {
    const theme = effectiveTheme();
    themeRoot.classList.toggle("light-theme", theme === "light");
    options.onChange?.(theme);
    themeSwitch.update({ value: theme, onChange: onThemeChange });
  }

  function setMode(mode: string) {
    themeRoot.dataset.mode = mode;
    try { localStorage.setItem(modeKey, mode); } catch {}
    syncThemeSwitch();
  }

  function restoreTheme() {
    let saved: string | null;
    try { saved = localStorage.getItem(modeKey); } catch { return; }
    if (!saved) {
      const legacy = options.legacyTheme?.();
      if (legacy) return setMode(legacy);
    }
    themeRoot.dataset.mode = saved === "light" || saved === "dark" ? saved : "system";
    syncThemeSwitch();
  }

  const themeEvents = new AbortController();
  const themeEventOptions = { signal: themeEvents.signal };
  systemTheme.addEventListener("change", syncThemeSwitch, themeEventOptions);
  window.addEventListener("storage", (event) => {
    if (event.key === modeKey || event.key === null) restoreTheme();
  }, themeEventOptions);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) restoreTheme();
  }, themeEventOptions);
  restoreTheme();
  return {
    setMode,
    dispose() {
      themeEvents.abort();
      themeSwitch.dispose();
    },
  };
}
