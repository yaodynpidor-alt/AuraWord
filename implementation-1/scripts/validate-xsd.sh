#!/usr/bin/env bash
# Validates generated OOXML parts against the ECMA-376 transitional XSDs (downloaded from python-openxml/python-docx ref/xsd) with xmllint.
# usage: bash scripts/validate-xsd.sh        (needs: xmllint, curl, npx tsx)
set -u
X=/tmp/xsd; mkdir -p $X/out && cd $X
for f in dml-diagram dml-main dml-picture dml-wordprocessingDrawing dml-chart dml-chartDrawing dml-lockedCanvas wml shared-math shared-relationshipReference shared-commonSimpleTypes shared-additionalCharacteristics shared-bibliography shared-customXmlDataProperties shared-customXmlSchemaProperties shared-documentPropertiesCustom shared-documentPropertiesExtended shared-documentPropertiesVariantTypes; do
  [ -s $f.xsd ] || curl -sfL -o $f.xsd "https://raw.githubusercontent.com/python-openxml/python-docx/master/ref/xsd/$f.xsd" || echo "cannot download $f.xsd"
done
[ -s xml.xsd ] || curl -sfL -o xml.xsd https://www.w3.org/2001/xml.xsd
sed -i 's|<xsd:import namespace="http://www.w3.org/XML/1998/namespace"/>|<xsd:import namespace="http://www.w3.org/XML/1998/namespace" schemaLocation="xml.xsd"/>|' wml.xsd shared-math.xsd
ROOT="$(cd "$OLDPWD" && pwd)"; (cd "$ROOT" && npx tsx scripts/xsd-dump-parts.ts 2>&1 | grep -v "Not implemented")
ok=0; bad=0
for f in out/*.xml; do
  if xmllint --noout --schema dml-diagram.xsd "$f" >/dev/null 2>/tmp/xsd-err.txt; then ok=$((ok+1)); else bad=$((bad+1)); echo "INVALID $f"; head -2 /tmp/xsd-err.txt | cut -c1-260; fi
done
echo "diagram parts (layoutDef/dataModel/styleDef/colorsDef): valid=$ok invalid=$bad"
# WordprocessingML parts of the sample packages written by the DOCX tests (run them first)
wbad=0
for pkg in roundtrip-sample format-sample; do
  f="$ROOT/docs/qa-2026/$pkg.docx"; [ -f "$f" ] || { echo "missing $f (run the docx tests first)"; continue; }
  rm -rf docx-$pkg && mkdir docx-$pkg && (cd docx-$pkg && unzip -q -o "$f")
  for part in document styles numbering settings header1 footer1; do
    p=docx-$pkg/word/$part.xml; [ -f $p ] || continue
    if xmllint --noout --schema wml.xsd $p >/dev/null 2>/tmp/xsd-err.txt; then echo "valid   $pkg/$part.xml"; else wbad=$((wbad+1)); echo "INVALID $pkg/$part.xml"; head -3 /tmp/xsd-err.txt | cut -c1-300; fi
  done
done
[ $bad -eq 0 ] && [ $wbad -eq 0 ]
