// Builds a Windows x64 portable ZIP without Wine/Windows: downloads the official Electron win32-x64 runtime,
// puts the AuraWord shell + built UI (dist/index.html) into resources/app and renames electron.exe -> AuraWord.exe.
// Usage: npm run build && node scripts/make-portable.mjs   -> release/AuraWord-win-x64-portable.zip
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import JSZip from 'jszip';

const ELECTRON = process.env.ELECTRON_VERSION || '33.4.11';
const root = path.resolve(import.meta.dirname, '..');
const cache = path.join(root, '.cache');
const out = path.join(root, 'release');
fs.mkdirSync(cache, { recursive: true }); fs.mkdirSync(out, { recursive: true });
if (!fs.existsSync(path.join(root, 'dist/index.html'))) throw new Error('run `npm run build` first');

const zipName = `electron-v${ELECTRON}-win32-x64.zip`;
const zipPath = path.join(cache, zipName);
if (!fs.existsSync(zipPath)) {
  console.log('downloading', zipName);
  execFileSync('curl', ['-L', '--fail', '-o', zipPath, `https://github.com/electron/electron/releases/download/v${ELECTRON}/${zipName}`], { stdio: 'inherit' });
}

const src = await JSZip.loadAsync(fs.readFileSync(zipPath));
const dst = new JSZip();
const APP = 'AuraWord-win-x64/';
for (const [name, entry] of Object.entries(src.files)) {
  if (entry.dir) continue;
  if (name === 'resources/default_app.asar') continue;
  const target = name === 'electron.exe' ? 'AuraWord.exe' : name;
  dst.file(APP + target, await entry.async('nodebuffer'), { unixPermissions: 0o755 });
}
const res = APP + 'resources/app/';
// offline speech-recognition models (Vosk ru/de/en) -> resources/models (served to the UI through the aura-model: scheme)
const modelDir = path.join(root, 'models');
const models = ['ru', 'de', 'en'].filter((l) => fs.existsSync(path.join(modelDir, l + '.tar.gz')));
if (models.length !== 3) console.warn('WARNING: models/{ru,de,en}.tar.gz missing — dictation will report that the model is not installed');
for (const l of models) dst.file(APP + `resources/models/${l}.tar.gz`, fs.readFileSync(path.join(modelDir, l + '.tar.gz')), { compression: 'STORE' });
dst.file(res + 'package.json', JSON.stringify({ name: 'auraword', productName: 'AuraWord', version: '0.3.0', main: 'main.cjs' }));
dst.file(res + 'main.cjs', fs.readFileSync(path.join(root, 'electron/main.cjs')));
dst.file(res + 'preload.cjs', fs.readFileSync(path.join(root, 'electron/preload.cjs')));
dst.file(res + 'dist/index.html', fs.readFileSync(path.join(root, 'dist/index.html')));
dst.file(APP + 'README-RUN.txt', 'AuraWord (portable)\r\n\r\n1. Распакуйте архив в любую папку.\r\n2. Запустите AuraWord.exe. Установка, Node.js, терминал и интернет не требуются.\r\n3. Диктовка работает офлайн: модели ru/de/en лежат в resources/models. Нужен микрофон и доступ к нему в «Параметры Windows → Конфиденциальность → Микрофон».\r\n4. Интерфейс загружается из resources/app/dist/index.html (локальный файл; localhost и сетевые запросы заблокированы).\r\n');
const buf = await dst.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 }, platform: 'UNIX' });
const file = path.join(out, 'AuraWord-win-x64-portable.zip');
fs.writeFileSync(file, buf);
console.log('written', file, (buf.length / 1048576).toFixed(1), 'MB');
