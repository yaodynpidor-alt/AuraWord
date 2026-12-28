// Single source of truth for "this is the starter template, not AuraWord" markers.
// Imported by guard-project.mjs, guard-test.mjs and exe-smoke.mjs.
// IMPORTANT: this file lives in scripts/ and is intentionally NOT scanned by the guard
// (the guard scans product code and the built UI only — see guard-project.mjs).
export const STARTER_MARKERS = ["Ready to build", "Arena Web Dev App", "Start prompting to build your app"];

// Markers that MUST be present in the real built UI (dist/index.html is a single inlined file).
// They are produced by the real application code, not by any template.
export const REAL_UI_MARKERS = [
  { name: "document title", test: (s) => /<title>[^<]*AuraWord/.test(s) },
  { name: "Ribbon component", test: (s) => s.includes("ribbon") },
  { name: "contentEditable editor surface", test: (s) => /contentEditable/i.test(s) },
  { name: "SmartArt subsystem", test: (s) => s.includes("urn:auraword/layout/") },
  { name: "DOCX writer (OOXML main namespace)", test: (s) => s.includes("http://schemas.openxmlformats.org/wordprocessingml/2006/main") },
];

export const hasStarterMarker = (text) => STARTER_MARKERS.find((m) => text.includes(m)) ?? null;
