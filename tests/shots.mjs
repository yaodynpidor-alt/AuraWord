// Visual snapshots of all tabs and menus -> docs/work/*.png (used for the reference comparison loops)
import { chromium } from 'playwright';
import path from 'path';
const out = process.env.OUT || 'docs/work';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 760 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForTimeout(500);
const clip = { x: 0, y: 0, width: 1920, height: 200 };
const tabs = { 'Главная': 'home', 'Вставка': 'insert', 'Макет': 'layout', 'Ссылки': 'refs', 'Рецензирование': 'review', 'Вид': 'view', 'Справка': 'help' };
for (const [n, id] of Object.entries(tabs)) { await p.getByRole('tab', { name: n, exact: true }).click(); await p.waitForTimeout(250); await p.screenshot({ path: `${out}/tab-${id}.png`, clip }); }
await p.getByRole('tab', { name: 'Главная', exact: true }).click();
await p.getByRole('tab', { name: 'Файл' }).click(); await p.waitForTimeout(200);
await p.getByRole('menuitem', { name: 'Создать', exact: true }).hover(); await p.waitForTimeout(200);
await p.screenshot({ path: `${out}/menu-file.png`, clip: { x: 0, y: 0, width: 700, height: 520 } });
await p.keyboard.press('Escape'); await p.mouse.click(900, 600);
await p.getByRole('button', { name: 'Цвет шрифта: меню' }).click(); await p.waitForTimeout(200);
await p.screenshot({ path: `${out}/menu-fontcolor.png`, clip: { x: 300, y: 60, width: 700, height: 420 } });
await p.mouse.click(900, 600);
await p.getByRole('button', { name: 'Вставить (Ctrl+V): меню' }).click(); await p.waitForTimeout(200);
await p.screenshot({ path: `${out}/menu-paste.png`, clip: { x: 0, y: 60, width: 500, height: 260 } });
await p.mouse.click(900, 600);
await p.getByRole('button', { name: 'Диктовать: меню' }).click(); await p.waitForTimeout(200);
await p.screenshot({ path: `${out}/menu-dictate.png`, clip: { x: 1300, y: 60, width: 620, height: 400 } });
await p.mouse.click(900, 600);
await p.screenshot({ path: `${out}/full.png`, clip: { x: 0, y: 0, width: 1920, height: 760 } });
console.log('errors:', errs.join('|') || 'none'); await b.close();
