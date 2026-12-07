// Copy parity (PLAN §4.3): every string matches the source it names, word for word, so
// medical and UI copy can't drift during the port.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Str } from '../../src/content/types.ts';
import { LANGS } from '../../src/lib/i18n.ts';

// The design v3 drop (V24, V30, 18 Nov 2026), overlaid on the v8 reference: its content pack is
// the copy baseline, at v8's path, with the v9 figure strings and the v2 copy trim; its README is
// v6's with a note added after line 1. Prototype refs read the drop's files at the top of
// design/v8/ (design v3's, with Design v2's shorter copy), not the v8 copies the drop left in
// design_handoff_tb_ph/prototype/. Before the drop: v8's copy differed from v6's only where v8
// dropped the em dashes (V8), changed the page titles (V9) and took the owner's wording: the
// 1555 note (V4), YAKAP in Learn L5 (V10) and "Aksesibilidad" (V11).
const design = 'design/v8/design_handoff_tb_ph';
const packLines = readFileSync(`${design}/reference/content-and-data-pack.md`, 'utf8').split('\n');
const readmeLines = readFileSync(`${design}/README.md`, 'utf8').split('\n');
// The owner's decisions by id ("### V4. …" up to the next heading). Found by id, not line:
// the lead adds new batches at the top of the file.
const decisions = readFileSync('docs/decisions.md', 'utf8').split(/^(?=#)/m);
const decision = (id: string) => decisions.find((section) => section.startsWith(`### ${id}. `));
const overridesDoc = readFileSync('docs/copy-overrides.md', 'utf8');

// Prototype strings sit in JS literals or markup; undo the escaping before comparing.
const prototype = (file: string) =>
  readFileSync(`design/v8/${file}`, 'utf8')
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function isStr(value: unknown): value is Str {
  return !!value && typeof value === 'object' && 'en' in value && 'fil' in value && 'src' in value;
}

// Listed at run time: Vitest's module cache keeps a transformed import.meta.glob, which
// silently left a new dictionary out of this test.
const dictionaryFiles = readdirSync('src/content').filter((f) => f.endsWith('.ts') && f !== 'types.ts');
const modules = await Promise.all(
  dictionaryFiles.map((f) => import(/* @vite-ignore */ pathToFileURL(resolve('src/content', f)).href) as Promise<Record<string, Record<string, unknown>>>),
);
const entries: { id: string; str: Str }[] = [];
for (const module of modules) {
  for (const [dictName, dict] of Object.entries(module)) {
    for (const [key, str] of Object.entries(dict)) if (isStr(str)) entries.push({ id: `${dictName}.${key}`, str });
  }
}

describe('copy dictionaries', () => {
  it('found every dictionary', () => {
    expect(dictionaryFiles.length).toBeGreaterThanOrEqual(8);
    expect(modules.every((m) => Object.keys(m).length > 0)).toBe(true);
    expect(entries.length).toBeGreaterThan(20);
  });

  it('has no em dash in any string, in either language (V8: the v8 pack has none)', () => {
    const dashed = entries.filter(({ str }) => LANGS.some((lang) => str[lang].includes('—'))).map(({ id }) => id);
    expect(dashed).toEqual([]);
  });

  for (const { id, str } of entries) {
    describe(id, () => {
      LANGS.forEach((lang, i) => {
        const ref = str.src[i];
        const text = str[lang];

        it(`${lang} matches ${ref}`, () => {
          if (ref === 'owner') {
            expect(str.origin).toBe('owner');
            return;
          }
          expect(text.trim(), 'empty string').not.toBe('');
          if (ref === 'derived') {
            expect(str.note, 'derived strings say how they were built').toBeTruthy();
            return;
          }
          const [kind, where] = ref.split(/:(.*)/);
          if (kind === 'decision') {
            // The owner's wording appears in quotes in that decision.
            expect(decision(where), `${ref} not found`).toBeDefined();
            expect(decision(where)).toContain(`"${text}"`);
            return;
          }
          const lines = { pack: packLines, readme: readmeLines }[kind];
          const source = lines ? lines[Number(where) - 1] : prototype(where);
          expect(source, `${ref} not found`).toBeDefined();
          if (/\{(?!date\})\w+\}/.test(text)) {
            // A template the prototype builds in code ('Hours: ' + h): each literal piece must be there.
            for (const piece of text.split(/\{\w+\}/).map((p) => p.trim()).filter(Boolean)) expect(source).toContain(piece);
            return;
          }
          // {date} follows the data files, so any "30 October 2026"-style date matches it.
          const pattern = text.split('{date}').map(escape).join(String.raw`\d{1,2} \p{L}+ \d{4}`);
          expect(source).toMatch(new RegExp(pattern, 'u'));
        });
      });

      it('has the origin its sources imply', () => {
        if (str.origin === 'pack') expect(str.src.every((r) => r.startsWith('pack:'))).toBe(true);
        if (str.origin === 'override') {
          expect(str.note, 'overrides name the pack line they replace').toMatch(/[Pp]ack :\d+/);
          expect(overridesDoc, 'every override is listed for the owner').toContain(id);
        }
        if (str.origin === 'decision') {
          expect(str.src.every((r) => r.startsWith('decision:'))).toBe(true);
          expect(overridesDoc, "the owner's wording is listed with the overrides").toContain(id);
        }
        if (str.origin === 'ui' && str.src[1] !== 'owner') expect(str.flags).toContain('FIL-REVIEW');
      });
    });
  }
});

describe('the Filipino the owner flagged for review (V10, V11)', () => {
  // Pack Filipino needs no FIL-REVIEW flag (D10), so the origin check above wouldn't miss one of
  // these, and launch-check would leave the string out of the native-speaker review queue.
  const flagged = [
    ['learn.l5_ol1', 'V10'],
    ['chrome.nav_a11y', 'V11'],
    ['about.a11y', 'V11'],
  ] as const;
  for (const [id, v] of flagged) {
    it(`${id} carries FIL-REVIEW on the Filipino ${v} quotes`, () => {
      const str = entries.find((entry) => entry.id === id)?.str;
      expect(str, `${id} not found`).toBeDefined();
      expect(decision(v), `${v} flags it`).toContain('FIL-REVIEW');
      expect(decision(v)).toContain(`"${str!.fil}"`);
      expect(str!.flags).toContain('FIL-REVIEW');
    });
  }
});

describe("the planner's stop texts: Design v2's shorter ones, still for the clinical review", () => {
  // The owner answered "Yes, ship them" on 18 Nov 2026 (the lead records it as V31): Design v2's
  // shorter explanations ship from the drop's tbph-core.js, and keep their [REVIEW] flag, so the
  // release gate's [review] list still counts them. Step 15's longer ones are only in the v8 copy.
  for (const key of ['stopText_xray', 'stopText_test', 'stopText_meds']) {
    it(`care.${key} is the drop's, with [REVIEW]`, () => {
      const str = entries.find((entry) => entry.id === `care.${key}`)?.str;
      expect(str, `care.${key} not found`).toBeDefined();
      expect(str!.src).toEqual(['proto:tbph-core.js', 'proto:tbph-core.js']);
      expect(str!.flags).toContain('REVIEW');
      const v8 = readFileSync('design/v8/design_handoff_tb_ph/prototype/tbph-core.js', 'utf8');
      for (const lang of LANGS) expect(v8, `the v8 tbph-core.js has the ${lang} text: not Design v2's`).not.toContain(str![lang]);
    });
  }
});

describe("Design v2's Places intro overrides the pack's (step 16)", () => {
  // The pack still has the longer intro, so the shorter one is an override: listed for the owner
  // to confirm (launch-check's "Copy overrides"), like the README wording that differs from the pack.
  it('places.intro is an override that names the pack lines it replaces', () => {
    const str = entries.find((entry) => entry.id === 'places.intro')?.str;
    expect(str?.origin).toBe('override');
    expect(str?.note).toMatch(/Pack :449 and :450/);
    expect(packLines[448]).toContain('TB testing and treatment are free at public health centers');
    expect(packLines[449]).toContain('Libre ang pagsusuri at gamutan sa TB');
    expect(packLines[448]).not.toContain(str!.en);
  });
});

describe('the passed-date note (V39, V41)', () => {
  // V39 decides when the note shows, and V41 (7 Dec 2026) gives its words: the design chat's
  // English and Filipino draft, so the Filipino carries FIL-REVIEW like every string not from the
  // pack. Both cite V41, and the check above holds each to V41's quotes, like every decision.
  it('place.accrPassed cites V41 in both languages, with FIL-REVIEW', () => {
    const str = entries.find((entry) => entry.id === 'place.accrPassed')?.str;
    expect(str, 'place.accrPassed not found').toBeDefined();
    expect(str!.origin).toBe('ui');
    expect(str!.src).toEqual(['decision:V41', 'decision:V41']);
    expect(str!.flags).toContain('FIL-REVIEW');
    expect(decision('V41'), 'V41 words the note').toMatch(/passed-date note/);
  });
});

describe('dictionaries an island merges', () => {
  // Home's island gets home + care; Places gets home + care + places; Place gets care +
  // place + the nav. A shared key would let one page's string silently replace another's.
  it('share no keys', async () => {
    const { home } = await import('../../src/content/home.ts');
    const { care } = await import('../../src/content/care.ts');
    const { places } = await import('../../src/content/places.ts');
    const { place } = await import('../../src/content/place.ts');
    const { chrome } = await import('../../src/content/chrome.ts');
    const sets = [Object.keys(home), Object.keys(care), Object.keys(places), Object.keys(place), ['nav_home']];
    expect(Object.keys(chrome)).toContain('nav_home');
    const seen = new Map<string, number>();
    sets.forEach((keys, i) => {
      for (const k of keys) {
        expect(seen.has(k), `${k} is in two dictionaries`).toBe(false);
        seen.set(k, i);
      }
    });
  });
});
