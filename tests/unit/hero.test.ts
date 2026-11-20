// Step 17, Home's hero (docs/step-17-design-v3.md, call 6; HANDOFF.md, "Design v3", Home): the
// badges' numbers come from the data at build time and agree with the claims the site already
// shows; their labels are HANDOFF's; the lungs are the drop's file, under 60 KB, drawn as a CSS
// mask from 768px only and not precached (V32): never an <img>, never preloaded.
// tests/e2e/hero.spec.ts checks the page.
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import claims from '../../data/claims.json' with { type: 'json' };
import { hero } from '../../src/content/home.ts';
import { fill, pick } from '../../src/content/types.ts';
import { heroFacts } from '../../src/lib/hero.ts';

const claim = (id: string) => {
  const found = (claims.claims as { id: string; en: string; fil: string; year: number }[]).find((c) => c.id === id);
  if (!found) throw new Error(`no claim ${id}`);
  return found;
};

describe("the hero's badges (design v3, from 1200px)", () => {
  const facts = heroFacts();

  it("read the latest testing sites and the 2023 cohort's treatment success from tb-ph-data.json, rounded as the prototype rounds", () => {
    expect(facts).toEqual({ sites: '2,929', sitesYear: '2024', success: '84%', successYear: '2023' });
  });

  it('agree with the claims the site already shows: test-network (2,929 in 2024, not the 992 rapid-test sites) and tx-success (84%, 2023)', () => {
    const sites = claim('test-network');
    expect(sites.en).toContain(`${facts.sites} TB testing sites`);
    expect(sites.fil).toContain(`${facts.sites} TB testing site`);
    expect(String(sites.year)).toBe(facts.sitesYear);
    const success = claim('tx-success');
    expect(success.en).toMatch(new RegExp(`^${facts.success} of people who started TB treatment in ${facts.successYear} were cured or finished it`));
    expect(success.fil).toContain(`${facts.success} ng nagsimula ng gamutan sa TB noong ${facts.successYear}`);
    expect(String(success.year)).toBe(facts.successYear);
  });

  it("take HANDOFF's labels, with the years from the data, in a dictionary only Home's island carries", () => {
    const en = pick(hero, 'en');
    const fil = pick(hero, 'fil');
    expect(fill(en.factSites, { year: facts.sitesYear })).toBe('TB testing sites (2024)');
    expect(fill(fil.factSites, { year: facts.sitesYear })).toBe('TB testing site (2024)');
    expect(fill(en.factSuccess, { year: facts.successYear })).toBe('cured or finished treatment (2023)');
    expect(fill(fil.factSuccess, { year: facts.successYear })).toBe('gumaling o nakatapos ng gamutan (2023)');
    const handoff = readFileSync('design/v8/HANDOFF.md', 'utf8');
    expect(handoff).toContain('Home badges: TB testing sites (2024) / TB testing site (2024); cured or finished treatment (2023) / gumaling o nakatapos ng gamutan (2023).');
    for (const key of ['factSites', 'factSuccess'] as const) expect(hero[key].flags, key).toContain('FIL-REVIEW');
    // Places' island takes `home` and `care` too: the badges stay out of its props.
    const views = ['About', 'Check', 'Data', 'Home', 'Install', 'Learn', 'NotFound', 'Offline', 'Place', 'PlaceMissing', 'PlaceShell', 'Places'];
    expect(views.filter((view) => /pick\(hero, /.test(readFileSync(`src/views/${view}.astro`, 'utf8')))).toEqual(['Home']);
  });
});

describe("the hero's lungs", () => {
  it("are the drop's file, byte for byte, and under 60 KB", () => {
    const ours = readFileSync('public/icons/lungs-v3.webp');
    expect(ours.equals(readFileSync('design/v8/icons/lungs-v3.webp'))).toBe(true);
    expect(statSync('public/icons/lungs-v3.webp').size).toBeLessThan(60 * 1024);
  });

  it("aren't precached (V32: phones don't show them), unlike the drop's sw.js", () => {
    expect(readFileSync('scripts/build-sw.mjs', 'utf8')).not.toContain('lungs-v3.webp');
    expect(readFileSync('design/v8/sw.js', 'utf8')).toContain("'./icons/lungs-v3.webp'");
  });

  it('are a CSS mask on four layers, each coloured by a --lung-* token: no <img>, no preload, no other reference', () => {
    const css = readFileSync('src/styles/home.css', 'utf8');
    expect(css.match(/url\(\/icons\/lungs-v3\.webp\)/g)).toHaveLength(2); // -webkit-mask and mask
    // V32: the masks apply from 768px only, so below it no mask image applies and none is requested.
    const query = css.slice(css.indexOf('@media (min-width: 48em) {'));
    expect(query.slice(0, query.indexOf('\n}\n'))).toContain('mask: url(/icons/lungs-v3.webp)');
    expect(css.slice(0, css.indexOf('@media (min-width: 48em) {'))).not.toContain('lungs-v3.webp');
    for (const token of ['lung-shadow', 'lung-lo', 'lung-hi', 'lung-spec']) expect(css).toContain(`background: var(--${token});`);
    const island = readFileSync('src/islands/Planner.tsx', 'utf8');
    expect(island).toContain('<div class="lungs hero-lungs">');
    expect(island).not.toMatch(/<img[^>]*lungs/);
    for (const file of ['src/layouts/BaseLayout.astro', 'src/views/Home.astro', 'src/islands/Planner.tsx']) expect(readFileSync(file, 'utf8'), file).not.toContain('lungs-v3.webp');
  });
});
