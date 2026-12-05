// The live palette is the calm colours (V38), in light and dark. They come from the design chat's
// theme.css of 5 Dec 2026, its calm theme, which isn't in the repo: its values are written here as
// literals, under each live token's name with the design token it pairs with. design/ keeps the
// v1 palette calm replaced (design/v8/theme.css), and nothing reads it for colours any more.
// Before V38: step 15.2's dark mode (V7) and design v3's tokens (step 17, V24, V25) took v1's.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readRules, readTokens } from './css-tokens.ts';

const tokens = readTokens('src/styles/tokens.css');

// Each themed token: calm's light value and its dark value, by the design token it pairs with
// (after --tb-). null: one value in both schemes, as calm's file has it, so no dark rule.
// Spelled as the file spells them; the hairline's var(--tb-ink) is the site's var(--ink).
const CALM: Record<string, [string, string | null]> = {
  canvas: ['#F5F5F7', '#0B0B0C'], // --tb-canvas
  surface: ['#FFFFFF', '#1C1C1E'], // --tb-surface
  ink: ['#1D1D1F', '#F5F5F7'], // --tb-ink
  'ink-fill': ['#1D1D1F', '#3A3A3C'], // --tb-ink-fill
  secondary: ['#424245', '#C7C7CC'], // --tb-secondary
  muted: ['#636366', '#A1A1A6'], // --tb-muted
  'control-edge': ['#86868B', '#8E8E93'], // --tb-control
  separator: ['#E5E5EA', '#2C2C2E'], // --tb-separator
  track: ['#D1D1D6', '#3A3A3C'], // --tb-track
  'link-underline': ['#AEAEB2', '#636366'], // --tb-underline
  chevron: ['#86868B', '#8E8E93'], // --tb-chevron
  'row-hover': ['#F2F2F7', '#232325'], // --tb-row-hover
  grabber: ['#C7C7CC', '#48484A'], // --tb-rule2
  scrim: ['rgba(0,0,0,0.32)', 'rgba(0,0,0,0.6)'], // --tb-scrim-32
  teal: ['#0F6B68', '#1A7A76'], // --tb-accent
  'teal-ink': ['#0F6B68', '#6CC7C3'], // --tb-accent-ink
  'teal-deep': ['#0B5552', '#8BD5D2'], // --tb-accent-text
  'teal-hover': ['#0B5552', '#208A86'], // --tb-accent-hover
  'teal-tint-13': ['rgba(15,107,104,0.11)', 'rgba(108,199,195,0.16)'], // --tb-tint-13
  'teal-tint-22': ['rgba(15,107,104,0.2)', 'rgba(108,199,195,0.26)'], // --tb-tint-22
  'teal-tint-14': ['rgba(15,107,104,0.12)', 'rgba(108,199,195,0.17)'], // --tb-tint-14
  'on-teal': ['#FFFFFF', null], // --tb-on-accent
  'tb-red': ['#C42032', '#F26A72'], // --tb-red
  title: ['#1D1D1F', '#F5F5F7'], // --tb-title
  here: ['#0A6CD6', '#409CFF'], // --tb-here
  brand: ['#0F6B68', '#6CC7C3'], // --tb-brand
  'map-ground': ['#E4E9E8', '#16201F'], // --tb-map-ground
  dot: ['#8E8E93', '#8E8E93'], // --tb-dot
  rule: ['#D1D1D6', '#38383A'], // --tb-rule
  'header-glass-bg': ['rgba(255,255,255,0.72)', 'rgba(28,28,30,0.76)'], // --tb-glass-72
  'header-glass-edge': ['rgba(0,0,0,0.1)', 'rgba(255,255,255,0.08)'], // --tb-shadow-12
  'tabbar-glass-bg': ['rgba(255,255,255,0.68)', 'rgba(28,28,30,0.72)'], // --tb-glass-68
  'tabbar-glass-edge': ['rgba(255,255,255,0.7)', 'rgba(255,255,255,0.10)'], // --tb-glass-70
  'sheet-glass-bg': ['rgba(255,255,255,0.64)', 'rgba(28,28,30,0.70)'], // --tb-glass-64
  'sheet-glass-edge': ['rgba(255,255,255,0.75)', 'rgba(255,255,255,0.12)'], // --tb-glass-75
  'canvas-bg': ['linear-gradient(180deg, #FFFFFF 0px, #F5F5F7 560px)', 'linear-gradient(180deg, #161618 0px, #0B0B0C 600px)'], // --tb-canvas-bg
  'map-bg': ['radial-gradient(680px 560px at 78% 330px, rgba(255,255,255,0.92), rgba(255,255,255,0) 68%), linear-gradient(172deg, #E2E7E6 0%, #E8ECEB 44%, #F2F3F3 100%)', 'radial-gradient(660px 540px at 78% 330px, rgba(108,199,195,0.10), rgba(108,199,195,0) 68%), linear-gradient(172deg, #1A2423 0%, #141B1A 50%, #0E1111 100%)'], // --tb-map-bg
  chrome: ['#F5F5F7', '#0B0B0C'], // --tb-chrome
  hairline: ['color-mix(in srgb, var(--ink) 8%, transparent)', null], // --tb-hairline
  'card-shadow': ['0 0 0 1px rgba(0,0,0,0.05), 0 1px 2px rgba(0,0,0,0.04), 0 18px 36px -24px rgba(0,0,0,0.2)', 'inset 0 1px 0 rgba(255,255,255,0.06), 0 0 0 1px rgba(255,255,255,0.05), 0 18px 36px -22px rgba(0,0,0,0.7)'], // --tb-card-shadow
  'float-shadow': ['0 2px 6px rgba(0,0,0,0.05), 0 28px 64px -24px rgba(0,0,0,0.26)', '0 2px 6px rgba(0,0,0,0.25), 0 28px 64px -24px rgba(0,0,0,0.75)'], // --tb-float-shadow
  'glass-fill': ['rgba(255,255,255,0.68)', 'rgba(28,28,30,0.68)'], // --tb-glass-fill
  'glass-bar': ['rgba(255,255,255,0.78)', 'rgba(22,22,24,0.76)'], // --tb-glass-bar
  'glass-edge': ['rgba(255,255,255,0.75)', 'rgba(255,255,255,0.12)'], // --tb-glass-edge
  'glass-shine': ['rgba(255,255,255,0.9)', 'rgba(255,255,255,0.14)'], // --tb-glass-shine
  'glass-sheen': ['rgba(255,255,255,0.28)', 'rgba(255,255,255,0.05)'], // --tb-glass-sheen
  'lung-lo': ['#9AAFAE', 'rgba(108,199,195,0.2)'], // --tb-lung-lo
  'lung-hi': ['#FFFFFF', 'rgba(231,240,240,0.42)'], // --tb-lung-hi
  'lung-spec': ['#FFFFFF', 'rgba(255,255,255,0.8)'], // --tb-lung-spec
  'lung-shadow': ['rgba(0,0,0,0.16)', 'rgba(0,0,0,0.35)'], // --tb-lung-shadow
  street: ['rgba(255,255,255,0.72)', 'rgba(255,255,255,0.08)'], // --tb-street
};

// Where the site departs from calm's file, and why: [scheme, value].
const V38: Record<string, ['light' | 'dark', string][]> = {
  // The lead's answer of 6 Dec 2026: calm's #86868B is 2.89:1 on the separator; #838388 is the
  // smallest step down calm's grey that reaches 3:1 (3.77:1 on the card).
  'control-edge': [['light', '#838388']],
  // V38: figures need 3:1 too. Calm's grey dots are 2.99:1 against the light page; #8D8D92 is
  // the smallest step that passes (3.03:1).
  dot: [['light', '#8D8D92']],
  // V38 (V16): the nearest shade of calm's #208A86 that gives white text 4.5:1 (4.52:1) and stays
  // lighter than the resting teal.
  'teal-hover': [['dark', '#188480']],
  // V38 keeps the manifest's colours for now (the lead's answer 5): the theme-color metas.
  chrome: [['light', '#DCE6E5'], ['dark', '#13272C']],
};

/** What the live token should hold: calm's value, or V38's where it departs. */
function want(name: string, scheme: 'light' | 'dark'): string | null {
  const [light, dark] = CALM[name];
  const own = V38[name]?.find(([s]) => s === scheme)?.[1];
  return own ?? (scheme === 'light' ? light : dark);
}

// Shadows are whole values: their shape, with calm's --tb-shadow-16 (rgba(0,0,0,0.14), dark
// 0.45) and --tb-glass-85 (rgba(255,255,255,0.85), dark 0.10) as their colours.
const SHADOWS: Record<string, [string, string]> = {
  'tabbar-shadow': ['0 10px 30px rgba(0, 0, 0, 0.14)', '0 10px 30px rgba(0, 0, 0, 0.45)'],
  'sheet-shadow': ['inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 20px 50px rgba(0, 0, 0, 0.14)', 'inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 20px 50px rgba(0, 0, 0, 0.45)'],
};

// Copies of a paired token's light value, which keep it in dark mode (V7): the map popups stay
// light over the light map, and the urgent screen keeps its colours.
const COPIES: Record<string, string> = {
  'map-popup-link': 'teal-deep',
  'map-popup-text': 'ink',
  'call-911-text': 'tb-red',
};

// Tokens with no design token, which keep their values: the urgent Film screen's, Paper and
// Field, the text on fills, and everything that isn't a colour. --call-911-hover was a copy of
// Canvas; V38 keeps it (the lead's answer 6), so it no longer is.
const KEPT: Record<string, string> = {
  'on-ink': '#FFFFFF',
  film: '#0E1A22',
  'film-muted': '#A9B4BA',
  'film-rule': '#33434D',
  'dot-on-film': '#8FA1AC',
  'tb-red-on-film': '#F0646C',
  'teal-on-film': '#6FB5B9',
  'paper-2': '#E8E4DA',
  'on-film': '#FFFFFF',
  'film-soft': 'rgba(255, 255, 255, 0.16)',
  'film-soft-hover': 'rgba(255, 255, 255, 0.26)',
  'call-911-hover': '#F1F3F4',
  paper: '#F2F0EA',
  field: '#FBFAF6',
  'glass-blur': 'blur(24px) saturate(1.5)',
  'glass-blur-sheet': 'blur(28px) saturate(1.5)',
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
  'tb-ease': 'cubic-bezier(0.23, 1, 0.32, 1)',
  'tb-ease-sheet': 'cubic-bezier(0.32, 0.72, 0, 1)',
  'tb-ease-move': 'cubic-bezier(0.77, 0, 0.175, 1)',
};

/** One spelling for a colour: hex in capitals, rgba() without spaces or trailing zeros. */
function norm(value: string): string {
  return value
    .trim()
    .replace(/rgba\(([^)]*)\)/gi, (_, args: string) => `rgba(${args.split(',').map((a) => String(parseFloat(a))).join(',')})`)
    .replace(/#[0-9a-f]{6}\b/gi, (hex) => hex.toUpperCase());
}

describe("the calm colours (V38; the design chat's theme.css of 5 Dec 2026)", () => {
  it.each(Object.keys(CALM))("--%s has calm's light value, or V38's", (name) => {
    expect(norm(tokens.light[name])).toBe(norm(want(name, 'light')!));
  });

  it.each(Object.keys(CALM).filter((name) => CALM[name][1] !== null))("--%s has calm's dark value, or V38's, on screen only", (name) => {
    expect(norm(tokens.dark[name])).toBe(norm(want(name, 'dark')!));
  });

  it('where V38 departs from calm, the value differs from calm\'s file', () => {
    for (const [name, own] of Object.entries(V38)) {
      for (const [scheme, value] of own) expect(norm(value), `--${name} in ${scheme}`).not.toBe(norm(CALM[name][scheme === 'light' ? 0 : 1]!));
    }
  });

  it.each(Object.entries(SHADOWS))("--%s takes calm's shadow colours, in light and dark", (name, [light, dark]) => {
    expect(norm(tokens.light[name])).toBe(norm(light));
    expect(norm(tokens.dark[name])).toBe(norm(dark));
  });

  it.each(Object.entries(COPIES))("--%s copies calm's light --%s, and keeps it in dark (V7)", (name, of) => {
    expect(tokens.light[name]).toBe(tokens.light[of]);
    expect(norm(tokens.light[name])).toBe(norm(CALM[of][0]));
    expect(tokens.dark[name]).toBeUndefined();
  });

  it('every other token keeps its value, byte for byte', () => {
    expect(Object.fromEntries(Object.keys(KEPT).map((name) => [name, tokens.light[name]]))).toEqual(KEPT);
  });

  it('there are no other tokens, and only the themed ones and the shadows change in dark mode', () => {
    expect(Object.keys(tokens.light).sort()).toEqual([...Object.keys(CALM), ...Object.keys(SHADOWS), ...Object.keys(COPIES), ...Object.keys(KEPT)].sort());
    const themed = Object.keys(CALM).filter((name) => CALM[name][1] !== null);
    expect(Object.keys(tokens.dark).sort()).toEqual([...themed, ...Object.keys(SHADOWS)].sort());
  });

  it('dark values apply on screen only, so a dark system setting prints light', () => {
    expect(tokens.darkQuery).toBe('screen and (prefers-color-scheme: dark)');
  });

  it("the motion curves are design v3's (design/v8/theme.css), which V38 doesn't change", () => {
    const drop = readRules('design/v8/theme.css');
    const shared = { ...drop.get(':root'), ...drop.get(':root, [data-theme-scope]') };
    for (const name of ['tb-ease', 'tb-ease-sheet', 'tb-ease-move']) expect(tokens.light[name], `--${name}`).toBe(shared[name]);
  });
});

// The shapes V38 changed. Calm's atmosphere is two stops, and starts above Map ground; the browser
// bar keeps the manifest's colour; the dot story takes the tokens, now calm's.
describe('the shapes the calm colours changed (V38)', () => {
  it('the light atmosphere runs from the card white to Canvas by 560px, and the dark one to the dark Canvas by 600px', () => {
    expect(tokens.light['canvas-bg']).toBe(`linear-gradient(180deg, ${tokens.light.surface} 0px, ${tokens.light.canvas} 560px)`);
    expect(tokens.dark['canvas-bg']).toMatch(new RegExp(`^linear-gradient\\(180deg, #[0-9A-F]{6} 0px, ${tokens.dark.canvas} 600px\\)$`));
  });

  it("the browser bar keeps the manifest's colours, so it no longer takes Map ground", () => {
    expect([tokens.light.chrome, tokens.dark.chrome]).toEqual(['#DCE6E5', '#13272C']);
    expect(tokens.light.chrome).not.toBe(tokens.light['map-ground']);
    expect(tokens.dark.chrome).not.toBe(tokens.dark['map-ground']);
  });

  it("the dot story's canvas reads its colours from the tokens, so it takes calm's (V7), no longer DotStory.dc.html's applyScheme palette", () => {
    const stage = readFileSync('src/islands/dotStage.ts', 'utf8');
    for (const name of ['canvas', 'ink', 'muted', 'separator', 'tb-red', 'dot']) expect(stage, `--${name}`).toContain(`v('--${name}')`);
  });
});
