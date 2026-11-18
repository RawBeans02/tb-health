// Step 17 (docs/step-17-design-v3.md, call 6): the fonts are self-hosted from the installed
// Fontsource packages through astro.config.mjs's fontProviders.local() entries (README:89, OFL
// 1.1): Atkinson Hyperlegible Next at 400, 400 italic and 700, and design v3's display weight,
// 500, for Home's headline (preloaded on Home only), Learn's title and the dot story's opening
// line; Newsreader 600 for the wordmark. Nothing is downloaded: each file is
// the package's. tests/e2e/shell.spec.ts checks the faces a page gets.
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const config = readFileSync('astro.config.mjs', 'utf8');
const variants = [...config.matchAll(/\{ weight: (\d+), style: '(\w+)', src: \[fontsource\('([\w-]+)', '([\w.-]+)'\)\] \}/g)].map((m) => ({ pkg: m[3], weight: Number(m[1]), style: m[2], file: m[4] }));

describe('self-hosted fonts', () => {
  it("Atkinson's variants are 400, 500 (design v3) and 700, and 400 italic; Newsreader's is 600", () => {
    expect(variants.map(({ pkg, weight, style }) => `${pkg} ${weight} ${style}`)).toEqual([
      'atkinson-hyperlegible-next 400 normal',
      'atkinson-hyperlegible-next 500 normal',
      'atkinson-hyperlegible-next 700 normal',
      'atkinson-hyperlegible-next 400 italic',
      'newsreader 600 normal',
    ]);
    expect(config.match(/provider: fontProviders\.local\(\)/g)).toHaveLength(2);
  });

  it("each comes from the installed Fontsource package, latin subset; the 500 is the package's 12.6 KB file", () => {
    for (const { pkg, weight, style, file } of variants) {
      expect(file).toBe(`${pkg}-latin-${weight}-${style}.woff2`);
      expect(statSync(`node_modules/@fontsource/${pkg}/files/${file}`).size, file).toBeGreaterThan(10_000);
    }
    expect(statSync('node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-500-normal.woff2').size).toBe(12_620);
  });

  it("every page preloads 400 and 700; Home adds the 500, its headline's weight, and no other page does (the lead's answer, 18 Nov 2026)", () => {
    const layout = readFileSync('src/layouts/BaseLayout.astro', 'utf8');
    expect(layout).toContain(`const preload = [{ weight: 400, style: 'normal' } as const, ...(display ? [{ weight: 500, style: 'normal' } as const] : []), { weight: 700, style: 'normal' } as const];`);
    expect(layout).toContain('<Font cssVariable="--font-atkinson" preload={preload} />');
    expect(layout).toContain('display = false } = Astro.props;');
    expect(layout.match(/<Font /g)).toHaveLength(2);
    // Only Home's view turns it on (the English and Filipino Home pages both render it).
    const views = ['About', 'Check', 'Data', 'Home', 'Install', 'Learn', 'NotFound', 'Offline', 'Place', 'PlaceMissing', 'PlaceShell', 'Places'];
    const on = views.filter((view) => /<BaseLayout\b[^>]*\sdisplay[\s>]/.test(readFileSync(`src/views/${view}.astro`, 'utf8')));
    expect(on).toEqual(['Home']);
  });
});
