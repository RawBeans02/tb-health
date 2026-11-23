// Step 17, design v3's depth (docs/step-17-design-v3.md, calls 7 and 8; HANDOFF.md, "Design v3";
// design/v8/theme.css): the white groups' card shadow, and the glass of the floating layer, read
// from the stylesheets. tests/e2e/depth.spec.ts, shell.spec.ts, dark.spec.ts and
// forced-colors.spec.ts check what a browser computes.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { styleRules, type StyleRule } from './css-tokens.ts';

const STYLES = readdirSync('src/styles').filter((f) => f.endsWith('.css')).map((f) => join('src', 'styles', f));
const RULES = STYLES.flatMap(styleRules);
const value = (r: StyleRule, property: string) => r.decls.filter(([p]) => p === property).map(([, v]) => v);
const where = (r: StyleRule) => `${r.file}: ${r.selectors.join(', ')}${r.at.length ? ` in ${r.at.join(' ')}` : ''}`;
/** My care's stylesheet: only the care views import it, and only care builds have them (D1). */
const CARE_CSS = join('src', 'styles', 'care.css');

describe('card depth (design v3: every white group gets --card-shadow; call 8)', () => {
  // A white group: the group radius on a surface fill (README's grouped list, About's cards, Data's
  // panels, Learn's figures and contents, Places' filters, empty state and map frame, Install's
  // status). The prototypes give every one the shadow, and nothing else has it: not the controls,
  // the discs, the sheets or the glass.
  const white = RULES.filter((r) => value(r, 'border-radius').includes('var(--radius-group)') && value(r, 'background').includes('var(--surface)'));

  it('finds the nine white groups', () => {
    expect(white.map((r) => r.selectors.join(', ')).sort()).toEqual(['.about-card', '.empty-panel', '.fig', '.filters-panel', '.group', '.install-done', '.map-frame', '.panel', '.toc-wide']);
  });

  it('every white group carries the card shadow, and nothing else does', () => {
    expect(white.filter((r) => !value(r, 'box-shadow').includes('var(--card-shadow)')).map(where)).toEqual([]);
    const shadowed = RULES.filter((r) => r.decls.some(([p, v]) => p === 'box-shadow' && v.includes('--card-shadow')));
    expect(shadowed.filter((r) => !white.includes(r) && r.file !== CARE_CSS).map(where)).toEqual([]);
  });

  it("My care's white groups (care.css, care builds only) are theme.css's three: a card, a list and the hero, each on a surface fill with its own radius", () => {
    const care = RULES.filter((r) => r.file === CARE_CSS && r.decls.some(([p, v]) => p === 'box-shadow' && v.includes('--card-shadow')));
    // And the QR's card (theme.css:868; phase D), white in both themes so scanners read it.
    expect(care.map(where)).toEqual([`${CARE_CSS}: .c-card`, `${CARE_CSS}: .c-list`, `${CARE_CSS}: .c-hero`, `${CARE_CSS}: .c-qr`]);
    for (const r of care) {
      expect(value(r, 'box-shadow'), where(r)).toEqual(['var(--card-shadow)']);
      expect(value(r, 'background'), where(r)).toEqual([r.selectors.includes('.c-qr') ? 'var(--qr-bg)' : 'var(--surface)']);
    }
    expect(care.map((r) => value(r, 'border-radius')[0])).toEqual(['22px', '22px', '28px', '20px']); // theme.css:766, :767, :825, :868
  });

  it('print has no card shadow: a page prints flat, as before design v3', () => {
    const print = RULES.filter((r) => r.at.includes('@media print') && r.selectors.includes(':root'));
    expect(print.flatMap((r) => value(r, '--card-shadow'))).toEqual(['none']);
  });
});

describe('glass (design v3: theme.css .tb-glass, .tb-bar, .tb-float as .glass, .glass-bar, .glass-float; call 7)', () => {
  // theme.css's three classes, with its --tb-* names as the site's (tokens.test.ts holds the values).
  const DROP = styleRules('design/v8/theme.css');
  const SITE_NAMES: Record<string, string> = { 'tb-glass-sheen': 'glass-sheen', 'tb-glass-fill': 'glass-fill', 'tb-glass-bar': 'glass-bar', 'tb-glass-edge': 'glass-edge', 'tb-glass-shine': 'glass-shine', 'tb-float-shadow': 'float-shadow', 'tb-hairline': 'hairline' };
  const site = (v: string) =>
    v
      .replace(/var\(--([\w-]+)\)/g, (m, name: string) => (SITE_NAMES[name] ? `var(--${SITE_NAMES[name]})` : m))
      .replace(/rgba\(([^)]*)\)/g, (_, args: string) => `rgba(${args.split(',').map((a) => a.trim()).join(', ')})`);
  const CLASSES = [
    ['.glass', '.tb-glass'],
    ['.glass-bar', '.tb-bar'],
    ['.glass-float', '.tb-float'],
  ] as const;
  const top = (rules: StyleRule[], selector: string) => {
    const found = rules.filter((r) => r.selectors.join(', ') === selector && !r.at.length);
    if (found.length !== 1) throw new Error(`${found.length} top-level ${selector} rules`);
    return found[0];
  };
  const inside = (at: RegExp) => RULES.filter((r) => r.at.length === 1 && at.test(r.at[0]));
  const decls = (rules: StyleRule[], selector: string) => Object.fromEntries(rules.filter((r) => r.selectors.includes(selector)).flatMap((r) => r.decls));

  it.each(CLASSES)("%s has theme.css's %s declarations, under the site's names", (ours, theirs) => {
    expect(top(RULES, ours).decls).toEqual(top(DROP, theirs).decls.map(([p, v]) => [p, site(v)]));
  });

  it('turns solid without blur support: an @supports not query, with a Rule edge', () => {
    const rules = inside(/^@supports not \(\(backdrop-filter: blur\(\dpx\)\) or \(-webkit-backdrop-filter: blur\(\dpx\)\)\)$/);
    for (const [ours] of CLASSES) expect(decls(rules, ours), ours).toEqual({ background: 'var(--surface)', 'border-color': 'var(--rule)' });
  });

  it('turns solid when the person asks for less transparency, with a Rule edge', () => {
    const rules = inside(/^@media \(prefers-reduced-transparency: reduce\)$/);
    for (const [ours] of CLASSES) expect(decls(rules, ours), ours).toEqual({ '-webkit-backdrop-filter': 'none', 'backdrop-filter': 'none', background: 'var(--surface)', 'border-color': 'var(--rule)' });
  });

  it('turns solid when the person asks for more contrast, with an Ink edge, over the Places map too', () => {
    const rules = inside(/^@media \(prefers-contrast: more\)$/);
    for (const selector of ['.glass', '.glass-bar', '.glass-float', ':root:has(.map-block) .glass-bar', ':root:has(.map-block) .glass-float']) {
      expect(decls(rules, selector), selector).toEqual({ '-webkit-backdrop-filter': 'none', 'backdrop-filter': 'none', background: 'var(--surface)', 'border-color': 'var(--ink)' });
    }
    // After V18's rule, with the same selectors, so its Ink edge wins there.
    const chrome = RULES.filter((r) => r.file.endsWith('chrome.css'));
    const index = (at: RegExp) => chrome.findIndex((r) => r.at.length === 1 && at.test(r.at[0]) && r.selectors.includes(':root:has(.map-block) .glass-bar'));
    expect(index(/prefers-color-scheme: dark/)).toBeGreaterThanOrEqual(0);
    expect(index(/prefers-contrast: more/)).toBeGreaterThan(index(/prefers-color-scheme: dark/));
  });

  it('turns solid in forced colours: the system Canvas and no blur', () => {
    const rules = inside(/^@media \(forced-colors: active\)$/);
    for (const [ours] of CLASSES) expect(decls(rules, ours), ours).toEqual({ '-webkit-backdrop-filter': 'none', 'backdrop-filter': 'none', background: 'Canvas' });
  });

  it('V18 stands: over the Places map in dark the header and tab bar are solid', () => {
    const rules = inside(/^@media screen and \(prefers-color-scheme: dark\)$/);
    for (const selector of [':root:has(.map-block) .glass-bar', ':root:has(.map-block) .glass-float']) {
      expect(decls(rules, selector), selector).toEqual({ '-webkit-backdrop-filter': 'none', 'backdrop-filter': 'none', background: 'var(--surface)', 'border-color': 'var(--rule)' });
    }
  });

  it("sits on the floating layer only: the header, the tab bar, Home's planner panel and its two badges (theme.css: \"the planner panel, sheets and badges\"), which carry no glass of their own", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(astro|tsx)$/.test(e.name) ? [join(dir, e.name)] : []));
    const users = files('src').flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/class="([^"]*\bglass(?:-bar|-float)?(?:\s[^"]*)?)"/g)].map((m) => `${file}: ${m[1]}`));
    expect(users.sort()).toEqual([
      join('src', 'components', 'SiteHeader.astro') + ': site-header-glass glass-bar',
      join('src', 'components', 'SiteHeader.astro') + ': tab-bar glass-float',
      join('src', 'islands', 'Planner.tsx') + ': hero-badge hero-badge--sites glass',
      join('src', 'islands', 'Planner.tsx') + ': hero-badge hero-badge--success glass',
      join('src', 'islands', 'Planner.tsx') + ': planner-sheet glass',
    ]);
    for (const selector of ['.site-header-glass', '.tab-bar', '.planner-sheet', '.hero-badge']) {
      expect(RULES.filter((r) => r.selectors.includes(selector)).flatMap((r) => r.decls.filter(([p]) => /backdrop-filter|^background$|^box-shadow$|^border(-bottom)?$/.test(p)).map(([p]) => `${selector} ${p}`))).toEqual([]);
    }
  });
});
