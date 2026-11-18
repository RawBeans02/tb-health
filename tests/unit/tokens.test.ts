// Step 15.2, dark mode (V7): tokens.css keeps every light value it had before dark mode
// (9075def), byte for byte, and takes its dark values from v8's theme.css, token by token. Since
// the design v3 drop (V24) replaced design/v8/theme.css and DotStory.dc.html with v3's themes, the
// live palette's are v8's copies in design/v8/design_handoff_tb_ph/prototype/, which the drop
// didn't replace (V25: the live palette stays).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readRules, readTokens } from './css-tokens.ts';

const tokens = readTokens('src/styles/tokens.css');
// theme.css's tokens, by their names after --tb-.
const unprefixed = (all: Record<string, string>) => Object.fromEntries(Object.entries(all).map(([name, value]) => [name.replace(/^tb-/, ''), value]));
const V8 = 'design/v8/design_handoff_tb_ph/prototype';
const v8 = readTokens(`${V8}/theme.css`);
const theme = { light: unprefixed(v8.light), dark: unprefixed(v8.dark) };

// tokens.css's :root at 9075def, the commit before dark mode.
const AT_9075DEF: Record<string, string> = {
  canvas: '#F1F3F4',
  surface: '#FFFFFF',
  ink: '#14212B',
  secondary: '#3F4B53',
  muted: '#56626A',
  'control-edge': '#7A858C',
  separator: '#E3E6E8',
  track: '#DADDE0',
  'link-underline': '#9AA3A8',
  chevron: '#8A949A',
  'row-hover': '#F6F8F8',
  grabber: '#C3C9CD',
  scrim: 'rgba(20, 33, 43, 0.32)',
  teal: '#1E6B70',
  'teal-deep': '#175458',
  'teal-tint-13': 'rgba(30, 107, 112, 0.13)',
  'teal-tint-22': 'rgba(30, 107, 112, 0.22)',
  'teal-tint-14': 'rgba(30, 107, 112, 0.14)',
  'on-teal': '#FFFFFF',
  'on-ink': '#FFFFFF',
  'tb-red': '#C42032',
  'map-ground': '#DCE6E5',
  film: '#0E1A22',
  'film-muted': '#A9B4BA',
  'film-rule': '#33434D',
  dot: '#7A8C97',
  'dot-on-film': '#8FA1AC',
  'tb-red-on-film': '#F0646C',
  'teal-on-film': '#6FB5B9',
  'paper-2': '#E8E4DA',
  'on-film': '#FFFFFF',
  'map-popup-link': '#175458',
  'map-popup-text': '#14212B',
  paper: '#F2F0EA',
  field: '#FBFAF6',
  rule: '#D9D5CB',
  'glass-blur': 'blur(24px) saturate(1.5)',
  'glass-blur-sheet': 'blur(28px) saturate(1.5)',
  'header-glass-bg': 'rgba(255, 255, 255, 0.72)',
  'header-glass-edge': 'rgba(20, 33, 43, 0.12)',
  'tabbar-glass-bg': 'rgba(255, 255, 255, 0.68)',
  'tabbar-glass-edge': 'rgba(255, 255, 255, 0.7)',
  'tabbar-shadow': '0 10px 30px rgba(20, 33, 43, 0.16)',
  'sheet-glass-bg': 'rgba(255, 255, 255, 0.64)',
  'sheet-glass-edge': 'rgba(255, 255, 255, 0.75)',
  'sheet-shadow': 'inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 20px 50px rgba(20, 33, 43, 0.16)',
  'font-body': 'var(--font-atkinson)',
  'font-wordmark': 'var(--font-newsreader)',
  'text-h1': 'clamp(2.125rem, 1.7rem + 1.8vw, 2.875rem)',
  'text-h2-route': 'clamp(1.5rem, 1.3rem + 0.9vw, 1.875rem)',
  'text-h2-nomatch': 'clamp(1.375rem, 1.25rem + 0.6vw, 1.75rem)',
  'text-h3-stop': 'clamp(1.25rem, 1.15rem + 0.4vw, 1.4375rem)',
  'text-20': 'max(20px, 1.25rem)',
  'text-19': 'max(19px, 1.1875rem)',
  'text-18': 'max(18px, 1.125rem)',
  'text-17': 'max(17px, 1.0625rem)',
  'text-16': 'max(16px, 1rem)',
  'text-15': 'max(15px, 0.9375rem)',
  'text-14': 'max(14px, 0.875rem)',
  'radius-sheet': '30px',
  'radius-tab': '26px',
  'radius-group': '18px',
  'radius-input': '16px',
  'radius-chip': '8px',
  'radius-capsule': '999px',
  'radius-track': '3px',
  'radius-toggle': '6px',
  'radius-skip': '4px',
  'space-4': '4px',
  'space-8': '8px',
  'space-12': '12px',
  'space-16': '16px',
  'space-24': '24px',
  'space-32': '32px',
  'space-48': '48px',
  'space-72': '72px',
  'space-112': '112px',
  container: '1120px',
  'container-wide': '1280px',
  reading: '760px',
  'reading-check': '640px',
  'tabbar-h': '70px',
  'focus-ring': '3px solid var(--ink)',
  'focus-ring-on-film': '3px solid var(--paper)',
};

// Tokens added with dark mode. Their light values are the ones the rules they replace had, so
// light mode is unchanged: a role that was one token in light and is two in theme.css (Ink and
// Ink as a fill; Teal, Teal as ink, its text and its hover), and the urgent Film screen's fixed
// colours (check.css had the soft buttons' as literals).
const ADDED: Record<string, string> = {
  'ink-fill': AT_9075DEF.ink,
  'teal-ink': AT_9075DEF.teal,
  'teal-hover': AT_9075DEF['teal-deep'],
  'call-911-text': AT_9075DEF['tb-red'],
  'call-911-hover': AT_9075DEF.canvas,
  'film-soft': 'rgba(255, 255, 255, 0.16)',
  'film-soft-hover': 'rgba(255, 255, 255, 0.26)',
};

// Tokens that aren't colours, added later: Design v2's motion curve (V30, step 16), as design
// v3's theme.css has it. One value in both schemes.
const MOTION: Record<string, string> = {
  'tb-ease': 'cubic-bezier(0.23, 1, 0.32, 1)',
};

// Design v3 (step 17, V24, V25, docs/step-17-design-v3.md call 1): the tokens the drop's
// theme.css (design/v8/theme.css) adds to its default theme, v1, the live palette, under the
// site's names: the atmosphere, the browser bar's colour, the hairline, the card and float
// shadows, the glass fills, the lungs' colours and the two other motion curves; with the hero
// (step 17, item 3), the streets on Home's backdrop, which call 1's list leaves out. By the name
// each has in theme.css, after --tb-.
const V3: Record<string, string> = {
  'canvas-bg': 'canvas-bg',
  'map-bg': 'map-bg',
  chrome: 'chrome',
  hairline: 'hairline',
  'card-shadow': 'card-shadow',
  'float-shadow': 'float-shadow',
  'glass-fill': 'glass-fill',
  'glass-bar': 'glass-bar',
  'glass-edge': 'glass-edge',
  'glass-shine': 'glass-shine',
  'glass-sheen': 'glass-sheen',
  'lung-lo': 'lung-lo',
  'lung-hi': 'lung-hi',
  'lung-spec': 'lung-spec',
  'lung-shadow': 'lung-shadow',
  street: 'street',
  'tb-ease-sheet': 'ease-sheet',
  'tb-ease-move': 'ease-move',
};
// One value in both schemes: the hairline is Ink at 8%, so it follows the scheme by itself, and
// the curves aren't colours. theme.css gives them no dark value either.
const V3_ONE_VALUE = ['hairline', 'tb-ease-sheet', 'tb-ease-move'];
// v1's rules in the drop's theme.css: the light one after the rules every theme shares, and the
// dark one in its dark @media.
const DROP = readRules('design/v8/theme.css');
const V1 = ':root, :root[data-theme="v1"], [data-theme-scope="v1"]';
const DARK_MEDIA = '@media (prefers-color-scheme: dark)';
const dropLight = unprefixed({ ...DROP.get(':root'), ...DROP.get(':root, [data-theme-scope]'), ...DROP.get(V1) });
const drop = {
  light: dropLight,
  dark: { ...dropLight, ...unprefixed({ ...DROP.get(`${DARK_MEDIA} :root, [data-theme-scope]`), ...DROP.get(`${DARK_MEDIA} ${V1}`) }) },
};
/** A theme.css value with its var(--tb-…) references renamed as the site names them (only Ink is referred to). */
const siteVars = (value: string) => value.replace(/var\(--tb-ink\)/g, 'var(--ink)');

// Each token with a dark value, and the theme.css token with the same light value and role.
const THEME: Record<string, string> = {
  canvas: 'canvas',
  surface: 'surface',
  ink: 'ink',
  'ink-fill': 'ink-fill',
  secondary: 'secondary',
  muted: 'muted',
  'control-edge': 'control',
  separator: 'separator',
  track: 'track',
  'link-underline': 'underline',
  chevron: 'chevron',
  'row-hover': 'row-hover',
  grabber: 'rule2',
  scrim: 'scrim-32',
  teal: 'accent',
  'teal-ink': 'accent-ink',
  'teal-deep': 'accent-text',
  'teal-tint-13': 'tint-13',
  'teal-tint-14': 'tint-14',
  'teal-tint-22': 'tint-22',
  'tb-red': 'red',
  'map-ground': 'map-ground',
  dot: 'dot',
  rule: 'rule',
  'header-glass-bg': 'glass-72',
  'header-glass-edge': 'shadow-12',
  'tabbar-glass-bg': 'glass-68',
  'tabbar-glass-edge': 'glass-70',
  'sheet-glass-bg': 'glass-64',
  'sheet-glass-edge': 'glass-75',
};
// Dark values the owner chose over theme.css's (docs/decisions.md): the theme.css token each one
// follows for its light value and role, and the owner's dark value.
const OWNER: Record<string, [string, string]> = {
  'teal-hover': ['accent-hover', '#288287'], // V16: white text at 4.5:1 or more (theme.css: #2A878C)
};
// Shadows are whole values here; theme.css has their colours.
const SHADOWS: Record<string, string[]> = { 'tabbar-shadow': ['shadow-16'], 'sheet-shadow': ['glass-85', 'shadow-16'] };
// theme.css tokens the site has no use for: no v8 page uses them either. (Film's soft buttons
// have their light values, but keep them in dark mode, V7: they're --film-soft*.)
const UNUSED = ['glass-hi-16', 'glass-hi-26'];

/** One spelling for a colour: hex in capitals, rgba() without spaces or trailing zeros. */
function norm(value: string): string {
  return value
    .trim()
    .replace(/rgba\(([^)]*)\)/gi, (_, args: string) => `rgba(${args.split(',').map((a) => String(parseFloat(a))).join(',')})`)
    .replace(/#[0-9a-f]{6}\b/gi, (hex) => hex.toUpperCase());
}

describe('light values (step 15.2)', () => {
  it('every token keeps its value from before dark mode, byte for byte', () => {
    expect(Object.fromEntries(Object.keys(AT_9075DEF).map((name) => [name, tokens.light[name]]))).toEqual(AT_9075DEF);
  });

  it('the tokens dark mode added have the light values of the ones they split from', () => {
    expect(Object.fromEntries(Object.keys(ADDED).map((name) => [name, tokens.light[name]]))).toEqual(ADDED);
    expect(Object.keys(tokens.light).sort()).toEqual([...Object.keys(AT_9075DEF), ...Object.keys(ADDED), ...Object.keys(MOTION), ...Object.keys(V3)].sort());
    expect(Object.fromEntries(Object.keys(MOTION).map((name) => [name, tokens.light[name]]))).toEqual(MOTION);
  });
});

describe("design v3's tokens (step 17): theme.css's default theme, v1 (design/v8/theme.css, V24, V25)", () => {
  it('the drop gives v1 each of them, in light and in dark', () => {
    expect(Object.values(V3).filter((tb) => !drop.light[tb])).toEqual([]);
    expect(Object.values(V3).filter((tb) => !drop.dark[tb])).toEqual([]);
  });

  it.each(Object.entries(V3))("--%s is v1's --tb-%s in light", (name, tb) => {
    expect(norm(tokens.light[name])).toBe(norm(siteVars(drop.light[tb])));
  });

  it.each(Object.entries(V3).filter(([name]) => !V3_ONE_VALUE.includes(name)))("--%s takes v1's dark --tb-%s, on screen only", (name, tb) => {
    expect(norm(tokens.dark[name])).toBe(norm(siteVars(drop.dark[tb])));
    expect(norm(tokens.dark[name])).not.toBe(norm(tokens.light[name]));
  });

  it.each(V3_ONE_VALUE)('--%s has one value in both schemes, as in theme.css', (name) => {
    expect(tokens.dark[name]).toBeUndefined();
    expect(drop.dark[V3[name]]).toBe(drop.light[V3[name]]);
  });

  it("the light atmosphere starts at Map ground and reaches Canvas by 960px; the dark one ends on the dark Canvas", () => {
    expect(tokens.light['canvas-bg']).toMatch(new RegExp(`linear-gradient\\(180deg, ${tokens.light['map-ground']} 0px, .*, ${tokens.light.canvas} 960px\\)$`));
    expect(tokens.dark['canvas-bg']).toMatch(new RegExp(`linear-gradient\\(180deg, ${tokens.dark['map-ground']} 0px, .*, ${tokens.dark.canvas} 800px\\)$`));
  });

  it('the browser bar takes the top of the page: Map ground in each scheme', () => {
    expect([tokens.light.chrome, tokens.dark.chrome]).toEqual([tokens.light['map-ground'], tokens.dark['map-ground']]);
  });
});

describe("dark values from v8's theme.css (design/v8/design_handoff_tb_ph/prototype/theme.css, V7, V25)", () => {
  it('apply on screen only, so a dark system setting prints light', () => {
    expect(tokens.darkQuery).toBe('screen and (prefers-color-scheme: dark)');
  });

  it('every theme.css token is ported or known to be unused', () => {
    const ported = new Set([...Object.values(THEME), ...Object.values(OWNER).map(([tb]) => tb), ...Object.values(SHADOWS).flat(), ...UNUSED]);
    expect(Object.keys(theme.light).filter((name) => !ported.has(name))).toEqual([]);
    expect(Object.keys(theme.dark).sort()).toEqual(Object.keys(theme.light).sort());
  });

  it.each(Object.entries(THEME))('--%s is --tb-%s: the same light value, and its dark value', (name, tb) => {
    expect(norm(tokens.light[name])).toBe(norm(theme.light[tb]));
    expect(norm(tokens.dark[name])).toBe(norm(theme.dark[tb]));
  });

  it.each(Object.entries(OWNER))("--%s keeps theme.css's light value and takes the owner's dark value", (name, [tb, dark]) => {
    expect(norm(tokens.light[name])).toBe(norm(theme.light[tb]));
    expect(norm(tokens.dark[name])).toBe(norm(dark));
  });

  it.each(Object.entries(SHADOWS))('--%s takes the dark colours of --tb-%s', (name, parts) => {
    let light = norm(tokens.light[name]);
    for (const tb of parts) expect(light).toContain(norm(theme.light[tb]));
    for (const tb of parts) light = light.replace(norm(theme.light[tb]), norm(theme.dark[tb]));
    expect(norm(tokens.dark[name])).toBe(light);
  });

  it("only those tokens and design v3's change in dark mode: the Film screen, the map popups and the rest keep theirs", () => {
    const v3Dark = Object.keys(V3).filter((name) => !V3_ONE_VALUE.includes(name));
    expect(Object.keys(tokens.dark).sort()).toEqual([...Object.keys(THEME), ...Object.keys(OWNER), ...Object.keys(SHADOWS), ...v3Dark].sort());
  });

  it('the dot story canvas gets the applyScheme palette (DotStory.dc.html)', () => {
    const story = readFileSync(`${V8}/DotStory.dc.html`, 'utf8');
    const dark = /dark \? \{ canvas: '([^']+)', ink: '([^']+)', dot: '([^']+)', muted: '([^']+)', sep: '([^']+)', red: '([^']+)' \}/.exec(story);
    expect(dark?.slice(1)).toEqual(['canvas', 'ink', 'dot', 'muted', 'separator', 'tb-red'].map((name) => tokens.dark[name]));
  });
});
