// Step 17, design v3 (HANDOFF.md, "18 Nov 2026"; docs/step-17-design-v3.md, call 5): the header
// shows the full nav from 1140px in English and 1240px in Filipino, and the same two numbers set
// the footer spacer, Check's pinned Next, the page's bottom scroll padding and the dot story's
// bottom allowance (they were 1000 and 1180px). One source, src/lib/breakpoints.ts; this test holds
// every place that uses them to it, so they can't drift apart: each stylesheet rule keyed on the
// page's language, and the dot story's script. tests/e2e/shell.spec.ts checks them in a browser.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NAV_WIDE } from '../../src/lib/breakpoints.ts';
import { navRoom } from '../../src/lib/dotstory.ts';
import { styleRules, type StyleRule } from './css-tokens.ts';

type Lang = keyof typeof NAV_WIDE;
type Rule = Omit<StyleRule, 'decls'> & { media: string[]; decls: string[] };

const STYLES = readdirSync('src/styles').filter((f) => f.endsWith('.css')).map((f) => join('src', 'styles', f));
// Each rule with its @media queries and its declarations as written ("display: none").
const RULES: Rule[] = STYLES.flatMap(styleRules).map((r) => ({ ...r, media: r.at.filter((a) => a.startsWith('@media')), decls: r.decls.map(([p, v]) => `${p}: ${v}`) }));
const langOf = (r: Rule): Lang | null => (/^html\[lang='(en|fil)'\]/.exec(r.selectors[0])?.[1] as Lang) ?? null;
/** Rules keyed on the page's language (html[lang='…']), each in one language only. */
const KEYED = RULES.filter((r) => r.selectors.some((s) => /html\[lang=/.test(s)));
const where = (r: Rule) => `${r.file}: ${r.selectors.join(', ')} in ${r.media.join(' ') || '(no @media)'}`;
/** The query a language's nav width gives: in em at 16px (audit B2), as the stylesheets write it. */
const wide = (lang: Lang) => `@media (min-width: ${NAV_WIDE[lang] / 16}em)`;

// The two other rules keyed on the language, both Filipino and both from HANDOFF's "18 Nov 2026":
// the header's spacing from 1280px, and the tab labels that may wrap under 352px.
const FIL_ROOMY = '@media (min-width: 80em)';
const FIL_NARROW = '@media (max-width: 21.99875em)';

describe('the nav breakpoints: one source (src/lib/breakpoints.ts)', () => {
  it("are HANDOFF's numbers: 1140px in English, 1240px in Filipino", () => {
    expect(NAV_WIDE).toEqual({ en: 1140, fil: 1240 });
  });

  it('each rule keyed on the language is in one language, in one @media', () => {
    expect(KEYED.length).toBeGreaterThanOrEqual(20);
    expect(KEYED.filter((r) => new Set(r.selectors.map((s) => /^html\[lang='(en|fil)'\]/.exec(s)?.[1] ?? null)).size !== 1 || !langOf(r)).map(where)).toEqual([]);
    expect(KEYED.filter((r) => r.media.length !== 1).map(where)).toEqual([]);
  });

  it("every one sits at its language's nav width, but Filipino's header spacing from 1280px and its tab labels under 352px", () => {
    const off = KEYED.filter((r) => r.media[0] !== wide(langOf(r)!) && !(langOf(r) === 'fil' && (r.media[0] === FIL_ROOMY || r.media[0] === FIL_NARROW)));
    expect(off.map(where)).toEqual([]);
  });

  it.each(['en', 'fil'] as const)('in %s, the width shows the nav and hides the tab bar, and sets the footer spacer, Next, the scroll padding and the dot story by it', (lang) => {
    const at = KEYED.filter((r) => r.media[0] === wide(lang));
    const rule = (selector: string) => at.find((r) => r.selectors.includes(selector))?.decls ?? [];
    const html = `html[lang='${lang}']`;
    expect(rule(`${html} .site-nav`)).toEqual(['display: block']);
    expect(rule(`${html} .tab-bar`)).toEqual(['display: none']);
    expect(rule(`${html} .site-footer-spacer`)).toEqual(['display: none']);
    expect(rule(`${html} .next-bar`)).toEqual(['bottom: 0']);
    expect(rule(`${html} .story`)).toEqual(['--nav-h: 0px']);
    expect(rule(html)).toEqual(['scroll-padding-bottom: 0']);
    expect(rule(`${html}:has(.next-bar)`)).toEqual(['scroll-padding-bottom: 78px']);
    // My care's pinned Next on the account page (care.css, care builds only; the plan's C11).
    expect(rule(`${html} .c-pin`)).toEqual(['position: static']);
    expect(new Set(at.map((r) => r.file))).toEqual(new Set(['chrome.css', 'global.css', 'check.css', 'data.css', 'care.css'].map((f) => join('src', 'styles', f))));
  });

  it("sets Filipino's header tighter (HANDOFF: links 6px at the sides, 2px apart, a 12px row gap; from 1280px 8px, 4px and 14px)", () => {
    const decls = (media: string, selector: string) => KEYED.find((r) => r.media[0] === media && r.selectors.includes(selector))?.decls;
    expect(decls(wide('fil'), "html[lang='fil'] .site-nav a")).toEqual(['padding: 0 6px']);
    expect(decls(wide('fil'), "html[lang='fil'] .site-nav ul")).toEqual(['gap: 2px']);
    expect(decls(wide('fil'), "html[lang='fil'] .site-header-row")).toEqual(['gap: 12px']);
    expect(decls(FIL_ROOMY, "html[lang='fil'] .site-nav a")).toEqual(['padding: 0 8px']);
    expect(decls(FIL_ROOMY, "html[lang='fil'] .site-nav ul")).toEqual(['gap: 4px']);
    expect(decls(FIL_ROOMY, "html[lang='fil'] .site-header-row")).toEqual(['gap: 14px']);
    expect(KEYED.filter((r) => r.media[0] === FIL_ROOMY).flatMap((r) => r.selectors).sort()).toEqual(["html[lang='fil'] .site-header-row", "html[lang='fil'] .site-nav a", "html[lang='fil'] .site-nav ul"]);
    expect(KEYED.filter((r) => r.media[0] === FIL_NARROW).map((r) => [r.selectors, r.decls])).toEqual([[["html[lang='fil'] .tab-bar a"], ['white-space: normal']]]);
  });

  it("the dot story's script: the tab bar's room ends at each language's width", () => {
    expect([navRoom('en', 1139), navRoom('en', 1140), navRoom('fil', 1239), navRoom('fil', 1240)]).toEqual([66, 0, 66, 0]);
    expect(readFileSync('src/lib/dotstory.ts', 'utf8')).toMatch(/NAV_WIDE\[lang\]/);
  });
});
