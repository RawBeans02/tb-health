// B23: a care build leaves My care's own _astro files out of the precache (scripts/care-assets.mjs,
// scripts/build-sw.mjs). A file a public page also uses, directly or through an import, stays in.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CARE_PAGES, careOnlyAssets } from '../../scripts/care-assets.mjs';

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function dist(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'tbph-dist-'));
  dirs.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

describe("My care's own files (B23)", () => {
  it('are what only the care pages use, followed through their imports', () => {
    const root = dist({
      'index.html': '<link rel="stylesheet" href="/_astro/BaseLayout.a1.css"><astro-island component-url="/_astro/Planner.b2.js" renderer-url="/_astro/client.c3.js"></astro-island>',
      'care.html': '<link rel="stylesheet" href="/_astro/BaseLayout.a1.css"><link rel="stylesheet" href="/_astro/care.d4.css"><astro-island component-url="/_astro/MyCare.e5.js" renderer-url="/_astro/client.c3.js"></astro-island>',
      'fil/care.html': '<astro-island component-url="/_astro/MyCare.e5.js" renderer-url="/_astro/client.c3.js"></astro-island>',
      'care/account.html': '<astro-island component-url="/_astro/Account.f6.js" renderer-url="/_astro/client.c3.js"></astro-island>',
      'fil/care/account.html': '<astro-island component-url="/_astro/Account.f6.js"></astro-island>',
      '_astro/Planner.b2.js': 'import{h}from"./hooks.g7.js";',
      '_astro/MyCare.e5.js': 'import{h}from"./hooks.g7.js";import{a}from"./api.h8.js";import("./FormSheet.i9.js")',
      '_astro/Account.f6.js': 'import{a}from"./api.h8.js";',
      '_astro/api.h8.js': 'export const a=1',
      '_astro/FormSheet.i9.js': 'import{s}from"./sheet.j0.js"',
      '_astro/sheet.j0.js': '',
      '_astro/hooks.g7.js': '',
      '_astro/client.c3.js': '',
      '_astro/BaseLayout.a1.css': '',
      '_astro/care.d4.css': '',
    });
    expect(careOnlyAssets(root)).toEqual(['_astro/Account.f6.js', '_astro/FormSheet.i9.js', '_astro/MyCare.e5.js', '_astro/api.h8.js', '_astro/care.d4.css', '_astro/sheet.j0.js']);
  });

  it('are none in a build without the care pages', () => {
    expect(careOnlyAssets(dist({ 'index.html': '<script src="/_astro/x.1.js"></script>', '_astro/x.1.js': '' }))).toEqual([]);
  });

  it("names astro.config.mjs's care routes, but not the offline page, whose files must stay in the precache", () => {
    const config = readFileSync('astro.config.mjs', 'utf8');
    for (const page of CARE_PAGES) expect(config).toContain(`'./src/care-pages/${page.replace(/\.html$/, '.astro')}'`);
    expect(CARE_PAGES.filter((page) => page.includes('offline'))).toEqual([]);
    expect(readFileSync('scripts/build-sw.mjs', 'utf8')).toContain('toLang(CARE_OFFLINE_PAGE, lang)');
  });

  it('are left out by build-sw in a care build only', () => {
    const script = readFileSync('scripts/build-sw.mjs', 'utf8');
    expect(script).toContain('const careOnly = new Set(care ? careOnlyAssets(dist) : []);');
    expect(script).toContain('&& !careOnly.has(file))');
  });
});
