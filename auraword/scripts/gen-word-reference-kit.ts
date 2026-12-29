/**
 * Generates the AW-006 Word Desktop SmartArt reference catalog and capture kit.
 * Does NOT fake Microsoft Word screenshots: every external renderer status is honestly marked "NOT TESTED".
 * Run: npx tsx scripts/gen-word-reference-kit.ts
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LAYOUTS, layoutCapabilities } from "../src/smartart/layouts";
import { defaultModel } from "../src/smartart/model";
import { drawingXml, dataXml, layoutXml } from "../src/smartart/ooxml";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "docs/aw006/smartart-reference");
fs.mkdirSync(OUT_DIR, { recursive: true });

const AUDIT_PATH = path.join(ROOT, "docs/smartart/catalog.json");
const auditCatalog = fs.existsSync(AUDIT_PATH) ? JSON.parse(fs.readFileSync(AUDIT_PATH, "utf8")) : null;
const auditById = new Map<string, Record<string, unknown>>(
  Array.isArray(auditCatalog?.layouts) ? auditCatalog.layouts.map((x: Record<string, unknown>) => [String(x.id), x]) : [],
);

const SCENARIOS = [
  "min",
  "mid",
  "max",
  "mid_medium_ru",
  "max_long_ru",
  "mid_long_de",
  "mid_empty",
  "nested_2_kids",
  "rtl",
  "picture_slot",
] as const;

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

const entries = LAYOUTS.map((l) => {
  const caps = layoutCapabilities(l);
  const m = defaultModel(l.id, l.sample.map((s, i) => ({
    id: `n${i}`,
    text: s.t || `Item ${i + 1}`,
    children: (s.c ?? []).map((c, j) => ({ id: `n${i}_${j}`, text: c || `Sub ${j + 1}`, children: [] })),
  })));
  const lx = layoutXml(m);
  const dx = dataXml(m, "rIdSA1d");
  const drx = drawingXml(m);
  const a = auditById.get(l.id);
  return {
    id: l.id,
    name: l.name,
    category: l.cat,
    origin: caps.origin,
    wordId: l.wordId ?? null,
    wordUniqueId: l.wordId ? `urn:microsoft.com/office/officeart/2005/8/layout/${l.wordId}` : null,
    minRoot: l.min,
    maxRoot: l.max,
    maxDepth: l.depth,
    supportsAssistant: caps.supportsAssistant,
    supportsBullets: caps.supportsBullets,
    bulletMode: caps.bulletMode,
    supportsImages: caps.supportsImages,
    probeScenarios: SCENARIOS.filter((s) => (s === "nested_2_kids" ? l.depth > 1 : s === "picture_slot" ? caps.supportsImages : true)),
    ooxmlDigestSha256: sha256(lx + "\n" + dx + "\n" + drx),
    aurawordAudit: a
      ? {
          minFontPx: a.minFontPx ?? a.minFont ?? null,
          minFontMediumPx: a.minFontMediumPx ?? null,
          minFontLongPx: a.minFontLongPx ?? null,
          minFontDePx: a.minFontDePx ?? null,
          issues: a.issues ?? [],
        }
      : null,
    referenceScreenshots: {
      wordDesktop: null,
      officeOnline: null,
      libreOffice: null,
      onlyOffice: null,
      googleDocs: null,
    },
    wordDesktopStatus: "NOT TESTED",
    officeOnlineStatus: "NOT TESTED",
    libreOfficeStatus: "NOT TESTED",
    onlyOfficeStatus: "NOT TESTED",
    googleDocsStatus: "NOT TESTED",
  };
});

const wordMapped = entries.filter((e) => e.origin === "word-mapped").length;
const customAuraWord = entries.filter((e) => e.origin === "custom-auraword").length;

const manifest = {
  schemaVersion: 2,
  release: "AW-006",
  generatedAt: new Date().toISOString(),
  environmentNote: "Generated in a Linux container without Microsoft Word Desktop, LibreOffice, ONLYOFFICE, or Google Docs live automation.",
  summary: {
    totalLayouts: entries.length,
    wordMapped,
    customAuraWord,
    officeOnlineVerified: 0,
    wordDesktopVerified: 0,
    libreOfficeVerified: 0,
    onlyOfficeVerified: 0,
    googleDocsVerified: 0,
  },
  layouts: entries,
};

fs.writeFileSync(path.join(OUT_DIR, "catalog.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

const readme = `# AW-006 SmartArt Word Desktop Reference Kit

This directory tracks the **real Microsoft Word Desktop reference catalog** for all ${entries.length} AuraWord SmartArt layouts.

## Honest Status

| Origin | Count | Word Desktop Screenshots | LibreOffice | ONLYOFFICE | Google Docs |
|---|---:|---|---|---|---|
| \`word-mapped\` (assigned \`wordId\`) | ${wordMapped} | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| \`custom-auraword\` (AuraWord-only IDs) | ${customAuraWord} | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| **Total** | **${entries.length}** | **0 verified** | **0 verified** | **0 verified** | **0 verified** |

AuraWord's own SVG previews and automated audit metrics are **never** treated as Microsoft Word Desktop references. Every external office suite remains \`NOT TESTED\` until captured on a machine with that software installed.

## How to Capture Real Word Desktop Reference Screenshots (Windows)

1. Use a dedicated Windows 10/11 machine with **Microsoft Word Desktop (Microsoft 365)** installed.
2. Run \`powershell -ExecutionPolicy Bypass -File scripts/capture-word-smartart.ps1 -OutDir .\\captures\` from this directory (or inspect the script first).
3. For each layout with a \`wordId\`, compare:
   - Shape proportions, connector geometry, arrow tips, and text insets
   - Font size floor at \`mid_medium_ru\`, \`max_long_ru\`, and \`mid_long_de\`
   - Hierarchy indentation, assistant lane placement, and hidden-node behavior
   - RTL mirroring (text stays readable, geometry mirrors)
   - Editable SmartArt reopening (\`SmartArt Tools > Design\` appears in Word)
4. Update \`catalog.json\` with captured PNG paths and mark each status \`PASS\`, \`PARTIAL\`, or \`FAIL\` — never leave inferred values.
`;

fs.writeFileSync(path.join(OUT_DIR, "REFERENCE_README.md"), readme, "utf8");

const ps1 = `# Requires: Windows 10/11 + Microsoft Word Desktop (COM automation)
# Purpose: Generate Word-native SmartArt reference screenshots into -OutDir without touching user documents.
param(
  [string]$OutDir = "$PSScriptRoot\\captures"
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$catalogPath = Join-Path $PSScriptRoot "catalog.json"
$catalog = Get-Content $catalogPath -Raw | ConvertFrom-Json

$word = $null
try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  foreach ($item in $catalog.layouts | Where-Object { $_.origin -eq "word-mapped" }) {
    $doc = $word.Documents.Add()
    try {
      $saLayout = $word.SmartArtLayouts | Where-Object { $_.Id -like "*$($item.wordId)" } | Select-Object -First 1
      if (-not $saLayout) {
        Write-Warning "Word SmartArt layout not found for $($item.id) ($($item.wordId))"
        continue
      }
      $shape = $doc.Shapes.AddSmartArt($saLayout, 72, 72, 432, 270)
      $safe = $item.id -replace '[^a-zA-Z0-9_-]', '_'
      $pdfPath = Join-Path $OutDir "$safe.pdf"
      $doc.ExportAsFixedFormat($pdfPath, 17)
      Write-Host "Captured $safe -> $pdfPath"
    } finally {
      $doc.Close(0)
    }
  }
} finally {
  if ($word) { $word.Quit(0) }
}
`;
fs.writeFileSync(path.join(OUT_DIR, "capture-word-smartart.ps1"), ps1, "utf8");

console.log(`Generated ${OUT_DIR}: ${entries.length} layouts (${wordMapped} word-mapped, ${customAuraWord} custom-auraword)`);
