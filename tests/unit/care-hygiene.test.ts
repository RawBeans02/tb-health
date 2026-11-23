// My care's browser code (src/islands/care, src/lib/care) against the plan's rules for it: no
// HTML from strings (T9, P:943), nothing stored on the device but the language (P:840), nothing
// personal in a URL (T7), and none of the Worker's code in a page bundle (P:116, P:636: the
// flag list stays on the server).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.(tsx?|astro|m?js)$/.test(e.name) ? [join(dir, e.name)] : []));
const CARE = [...walk('src/islands/care'), ...walk('src/lib/care')];
const read = (file: string) => readFileSync(file, 'utf8');

describe("My care's browser code", () => {
  it('exists where the rules look', () => {
    expect(CARE).toEqual(expect.arrayContaining([join('src', 'islands', 'care', 'Account.tsx'), join('src', 'lib', 'care', 'api.ts')]));
  });

  it('never turns a string into HTML (T9)', () => {
    expect(CARE.filter((f) => /innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML|document\.write|set:html/.test(read(f)))).toEqual([]);
  });

  it('stores nothing on the device: no storage, cookies or caches of its own (P:840)', () => {
    expect(CARE.filter((f) => /localStorage|sessionStorage|indexedDB|document\.cookie|caches\.|navigator\.storage/.test(read(f)))).toEqual([]);
  });

  it('puts no number, PIN or code in a URL: everything goes in a JSON body (T7)', () => {
    expect(CARE.filter((f) => /[?&](phone|pin|code|name)=/.test(read(f)))).toEqual([]);
    expect(CARE.filter((f) => /URLSearchParams/.test(read(f)))).toEqual([]);
  });

  it("no file in src/ imports the Worker's code", () => {
    expect(walk('src').filter((f) => /from\s+['"][^'"]*\/worker\/|import\(\s*['"][^'"]*\/worker\//.test(read(f)))).toEqual([]);
  });
});
