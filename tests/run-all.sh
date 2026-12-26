#!/bin/bash
# Reproducible test run. Requires: npm run build; playwright (+ chromium); models/*.tar.gz; for the Electron test: a Linux electron binary (ELECTRON_BIN).
set -e
cd "$(dirname "$0")/.."
mkdir -p release docs/compare docs/work
echo "== static: no localhost ==";        node tests/no-localhost.mjs
echo "== SmartArt end-to-end ==";         node tests/smartart.e2e.mjs
echo "== DOCX round trip ==";             node tests/docx.e2e.mjs
echo "== performance ==";                 node tests/perf.e2e.mjs
echo "== dictation (RU/DE/EN, errors) =="; node tests/dictation.e2e.mjs
echo "== all buttons ==";                 node tests/buttons.e2e.mjs
echo "== Electron shell (needs ELECTRON_BIN) =="; [ -n "$ELECTRON_BIN" ] && node tests/electron.e2e.mjs || echo "skipped"
