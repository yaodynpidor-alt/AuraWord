// Static guarantee: no localhost / dev-server / remote URL is referenced by the shipped UI or the desktop shell.
import fs from 'fs'; import path from 'path';
let bad = 0; const fail = (m) => { bad++; console.log('FAIL', m); };
const scan = (dir, exts) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? scan(path.join(dir, e.name), exts) : exts.some((x) => e.name.endsWith(x)) ? [path.join(dir, e.name)] : []);
for (const f of [...scan('src', ['.ts', '.tsx']), ...scan('electron', ['.cjs', '.json'])]) {
  const t = fs.readFileSync(f, 'utf8');
  if (/localhost|127\.0\.0\.1|0\.0\.0\.0|http\.createServer|express\(|vite preview/.test(t.replace(/Subject: .*|\/\/ .*|\/\*[\s\S]*?\*\//g, (m) => (/localhost|127\.0\.0\.1/.test(m) ? '' : m)))) fail(`${f} references a local server`);
}
const html = fs.readFileSync('dist/index.html', 'utf8');
for (const m of html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)) fail('dist/index.html loads remote resource ' + m[1]);
if (/<script[^>]+src="\//.test(html)) fail('dist/index.html uses root-absolute script (needs a server)');
const main = fs.readFileSync('electron/main.cjs', 'utf8');
if (!/loadFile\(/.test(main) || /loadURL\(/.test(main)) fail('electron main must use loadFile and never loadURL');
if (!/onBeforeRequest/.test(main)) fail('network lock missing');
console.log(bad ? `${bad} FAILED` : 'PASS no localhost / no server / no remote resources; shell uses loadFile + network lock'); process.exit(bad ? 1 : 0);
