// B23: in a build with My care (TBPH_CARE=true), the _astro files only My care's pages use stay
// out of the service worker's precache. Those pages are network-only (src/sw-care-first.ts), so
// their islands and stylesheet would spend the precache's budget (scripts/build-sw.mjs: 61
// entries) on files no offline visit can use. A file a public page also uses stays in.
//
// What a page uses: the /_astro/ files its HTML names (scripts, stylesheets, an island's
// component-url and renderer-url), and every file those scripts import (./name.js), followed to
// the end. Public builds don't call this.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * My care's pages, as dist/ files (astro.config.mjs CARE_ROUTES; build.format 'file'). Not the
 * care offline page (care/offline.html): the service worker serves it with no network, so every
 * file it uses must stay in the precache, and it uses the site's own files only.
 */
export const CARE_PAGES = ['care.html', 'fil/care.html', 'care/account.html', 'fil/care/account.html', 'care/patients.html', 'fil/care/patients.html'];

const HTML_REF = /\/_astro\/([\w.-]+\.(?:js|css))\b/g;
const JS_IMPORT = /["'`]\.\/([\w.-]+\.(?:js|css))["'`]/g;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
}

/** Every _astro file the pages use, by name: what their HTML names, and what those scripts import. */
function used(dist, pages) {
  const seen = new Set();
  const queue = pages.flatMap((page) => [...readFileSync(join(dist, page), 'utf8').matchAll(HTML_REF)].map((m) => m[1]));
  while (queue.length) {
    const name = queue.pop();
    if (seen.has(name)) continue;
    seen.add(name);
    if (!name.endsWith('.js')) continue;
    let text;
    try {
      text = readFileSync(join(dist, '_astro', name), 'utf8');
    } catch {
      continue; // named but not built: build-sw and check-links report that
    }
    for (const m of text.matchAll(JS_IMPORT)) queue.push(m[1]);
  }
  return seen;
}

/** The _astro files (as `_astro/name`) that only My care's pages use, sorted. */
export function careOnlyAssets(dist) {
  const pages = walk(dist)
    .filter((file) => file.endsWith('.html'))
    .map((file) => relative(dist, file).split(sep).join('/'));
  const care = used(dist, pages.filter((page) => CARE_PAGES.includes(page)));
  const shared = used(dist, pages.filter((page) => !CARE_PAGES.includes(page)));
  return [...care].filter((name) => !shared.has(name)).map((name) => `_astro/${name}`).sort();
}
