// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { TABS } from '../src/ui/ribbonDef';
import type { Item, MI } from '../src/ui/ribbonDef';
import { registry } from '../src/app/commands';

const ids = new Set<string>();
const walkMenu = (m: any) => { if (Array.isArray(m)) m.forEach((x: MI) => { if (x.cmd) ids.add(x.cmd); if (x.sub) walkMenu(x.sub); }); };
TABS.forEach((t) => t.groups.forEach((g) => g.blocks.forEach((b) => (Array.isArray(b) ? b.flat() : [b as Item]).forEach((it: any) => { if (it.cmd) ids.add(it.cmd); if (it.menu) walkMenu(it.menu); }))));
describe('ribbon ↔ command system', () => {
  it('every ribbon/menu command id is registered', () => {
    const missing = [...ids].filter((i) => !registry[i] && !['imgH', 'imgW'].includes(i)); expect(missing).toEqual([]);
  });
  it('unsupported commands carry an honest reason and are disabled', () => {
    Object.values(registry).filter((c) => c.status === 'unsupported').forEach((c) => { expect(c.reason).toBeTruthy(); expect(c.enabled?.({} as any)).toBe(false); });
  });
  it('all main tabs required by the spec exist', () => { ['home', 'insert', 'draw', 'design', 'layout', 'references', 'mailings', 'review', 'view', 'help', 'developer'].forEach((t) => expect(TABS.some((x) => x.id === t)).toBe(true)); });
});
