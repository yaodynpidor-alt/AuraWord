#!/bin/bash
# Reproducible test run. Requires: npm run build; playwright (npm i -D playwright && npx playwright install chromium); python3.
set -e
cd "$(dirname "$0")/.."
mkdir -p release docs/compare
echo "== static: no localhost ==";        node tests/no-localhost.mjs
echo "== SmartArt end-to-end ==";         node tests/smartart.e2e.mjs
echo "== SmartArt, all layouts sheet =="; node tests/smartart.sheet.mjs
echo "== DOCX round trip ==";             node tests/docx.e2e.mjs
echo "== DOCX package integrity ==";      python3 tests/verify_docx.py release/test-mixed.docx
echo "== performance ==";                 node tests/perf.e2e.mjs
