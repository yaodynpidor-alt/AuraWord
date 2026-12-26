"""Package-level DOCX checks: every part is well-formed XML, every relationship target exists, content types cover all parts."""
import sys, zipfile, posixpath
import xml.etree.ElementTree as ET
f = sys.argv[1]; z = zipfile.ZipFile(f); names = set(z.namelist()); bad = 0
def fail(m):
    global bad; bad += 1; print('FAIL', m)
ct = ET.fromstring(z.read('[Content_Types].xml')); ns = '{http://schemas.openxmlformats.org/package/2006/content-types}'
defaults = {d.get('Extension').lower() for d in ct.findall(ns + 'Default')}; overrides = {o.get('PartName') for o in ct.findall(ns + 'Override')}
for n in names:
    if n.endswith('/') : continue
    if n.endswith(('.xml', '.rels')):
        try: ET.fromstring(z.read(n))
        except Exception as e: fail(f'{n} not well-formed: {e}')
    if n != '[Content_Types].xml' and '/' + n not in overrides and n.rsplit('.', 1)[-1].lower() not in defaults: fail(f'{n} has no content type')
for n in [x for x in names if x.endswith('.rels')]:
    base = posixpath.dirname(posixpath.dirname(n))
    for r in ET.fromstring(z.read(n)):
        if r.get('TargetMode') == 'External': continue
        t = r.get('Target'); p = t.lstrip('/') if t.startswith('/') else posixpath.normpath(posixpath.join(base, t))
        if p not in names: fail(f'{n}: missing target {p}')
doc = z.read('word/document.xml').decode()
print('parts:', len(names), '| drawings:', doc.count('<w:drawing>'), '| tables:', doc.count('<w:tbl>'), '| smartart markers:', doc.count('aw-smartart:'))
print('ALL PACKAGE CHECKS PASSED' if not bad else f'{bad} FAILED'); sys.exit(1 if bad else 0)
