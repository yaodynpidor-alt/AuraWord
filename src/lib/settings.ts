"use client";
import { useCallback, useEffect, useState } from "react";

export type Settings = {
  theme: "light" | "dark" | "system";
  showRuler: boolean;
  showMarks: boolean;
  showNav: boolean;
  spellcheck: boolean;
  autosaveSec: number;
  pasteDefault: "keep" | "merge" | "text";
  hiddenTabs: string[];
  developerTab: boolean;
  qat: string[];
  qatBelow: boolean;
  recentFonts: string[];
  recentColors: string[];
  author: string;
  defaultZoom: number;
  collapsedRibbon: boolean;
  showStatusWords: boolean;
  viewMode: "print" | "web" | "read" | "outline";
};

export const DEFAULT_SETTINGS: Settings = {
  theme: "light",
  showRuler: true,
  showMarks: false,
  showNav: false,
  spellcheck: true,
  autosaveSec: 30,
  pasteDefault: "keep",
  hiddenTabs: [],
  developerTab: false,
  qat: ["save", "undo", "redo"],
  qatBelow: false,
  recentFonts: [],
  recentColors: [],
  author: "Автор",
  defaultZoom: 100,
  collapsedRibbon: false,
  showStatusWords: true,
  viewMode: "print",
};

const KEY = "auraword.settings.v1";

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* ignore corrupted settings */
  }
  return DEFAULT_SETTINGS;
}

export function useSettings() {
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setSettingsState(loadSettings());
    setLoaded(true);
  }, []);
  const setSettings = useCallback((patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...(typeof patch === "function" ? patch(prev) : patch) };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage full */
      }
      return next;
    });
  }, []);
  return { settings, setSettings, loaded };
}
