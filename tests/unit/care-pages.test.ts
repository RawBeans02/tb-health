// My care's pages (MY-CARE-PLAN 2.5, B22): astro.config.mjs adds /care, /fil/care, /care/account
// and /fil/care/account only when TBPH_CARE=true in the environment. Never from a .env file, which
// build-sw.mjs, build-headers.mjs and check-links.mjs don't read. Nothing in src/pages leads to the
// care views, their copy or their stylesheet, which Astro would bundle into every build.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AstroIntegration } from 'astro';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import config from '../../astro.config.mjs';

type Setup = NonNullable<AstroIntegration['hooks']['astro:config:setup']>;

const integration = config.integrations?.flat().find((i): i is AstroIntegration => !!i && i.name === 'tbph-care-pages');
const saved = process.env.TBPH_CARE;
const dirs: string[] = [];

afterEach(() => {
  if (saved === undefined) delete process.env.TBPH_CARE;
  else process.env.TBPH_CARE = saved;
});
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** The routes the config adds for TBPH_CARE in the environment (undefined: unset) and optional .env files. */
function routes(value: string | undefined, envFiles: Record<string, string> = {}, command = 'build'): string[] {
  if (value === undefined) delete process.env.TBPH_CARE;
  else process.env.TBPH_CARE = value;
  const root = mkdtempSync(join(tmpdir(), 'tbph-care-env-'));
  dirs.push(root);
  for (const [name, text] of Object.entries(envFiles)) writeFileSync(join(root, name), text);
  const added: string[] = [];
  const setup = integration?.hooks['astro:config:setup'] as Setup;
  const injectRoute = (route: { pattern: string; entrypoint: string | URL }) => added.push(`${route.pattern} ${route.entrypoint}`);
  setup({ config: { root: pathToFileURL(`${root}/`), vite: {} }, command, injectRoute } as unknown as Parameters<Setup>[0]);
  return added;
}

const ALL = [
  '/care ./src/care-pages/care.astro',
  '/fil/care ./src/care-pages/fil/care.astro',
  '/care/account ./src/care-pages/care/account.astro',
  '/fil/care/account ./src/care-pages/fil/care/account.astro',
  '/care/patients ./src/care-pages/care/patients.astro',
  '/fil/care/patients ./src/care-pages/fil/care/patients.astro',
  '/care/offline ./src/care-pages/care/offline.astro',
  '/fil/care/offline ./src/care-pages/fil/care/offline.astro',
];

describe("My care's pages (2.5, B22)", () => {
  it("are added only when TBPH_CARE is true; unset, empty or false is the schema's default, off", () => {
    expect(integration).toBeDefined();
    expect(routes(undefined)).toEqual([]);
    expect(routes('')).toEqual([]);
    expect(routes('false')).toEqual([]);
    expect(routes('true')).toEqual(ALL);
    expect(routes('true', {}, 'dev')).toEqual(ALL);
  });

  it('refuse any other value', () => {
    for (const value of ['True', '1', 'yes', 'on']) expect(() => routes(value), value).toThrow(/must be true or false/);
  });

  it('refuse a .env file that sets the switch, whatever the environment says (B22)', () => {
    expect(() => routes(undefined, { '.env': 'TBPH_CARE=true\n' })).toThrow(/\.env sets TBPH_CARE/);
    expect(() => routes('true', { '.env': 'TBPH_CARE=true\n' })).toThrow(/environment only/);
    expect(() => routes(undefined, { '.env': 'TBPH_CARE=false\n' })).toThrow(/\.env sets TBPH_CARE/);
    expect(() => routes(undefined, { '.env.production': '  export TBPH_CARE=true\n' })).toThrow(/\.env\.production sets TBPH_CARE/);
    expect(() => routes(undefined, { '.env.local': 'TBPH_CARE: true\n' })).toThrow(/\.env\.local sets TBPH_CARE/);
  });

  it('ignore .env files that leave the switch alone', () => {
    expect(routes(undefined, { '.env': 'TBPH_CHECK=false\n# TBPH_CARE=true\nNOT_TBPH_CARE=true\n' })).toEqual([]);
    expect(routes('true', { '.env': 'TBPH_CHECK=false\n' })).toEqual(ALL);
  });

  it("are the only way in to the care views, their copy, their stylesheet and their islands", () => {
    const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.(astro|tsx?)$/.test(f));
    const importing = (pattern: RegExp) => files.filter((f) => pattern.test(readFileSync(join('src', f), 'utf8'))).sort();
    expect(importing(/\/views\/MyCare\.astro'/)).toEqual(['care-pages/care.astro', 'care-pages/fil/care.astro']);
    expect(importing(/\/views\/Account\.astro'/)).toEqual(['care-pages/care/account.astro', 'care-pages/fil/care/account.astro']);
    expect(importing(/\/views\/CareOffline\.astro'/)).toEqual(['care-pages/care/offline.astro', 'care-pages/fil/care/offline.astro']);
    expect(importing(/\/views\/Patients\.astro'/)).toEqual(['care-pages/care/patients.astro', 'care-pages/fil/care/patients.astro']);
    expect(importing(/\/styles\/care\.css'/)).toEqual(['views/Account.astro', 'views/MyCare.astro', 'views/Patients.astro']);
    // My care's copy, islands and browser code (src/islands/care, src/lib/care): only the care
    // views and that code itself.
    const careOnly = (files: string[]) => files.filter((f) => !/^(?:views\/(?:MyCare|Account|CareOffline|Patients)\.astro|islands\/care\/|lib\/care\/)/.test(f));
    expect(importing(/\/content\/(?:mycare|account|patients)\.ts'/)).toEqual(expect.arrayContaining(['views/Account.astro', 'views/MyCare.astro', 'views/Patients.astro']));
    expect(careOnly(importing(/\/content\/(?:mycare|account|patients)\.ts'/))).toEqual([]);
    expect(careOnly(importing(/['"][^'"]*\bcare\/[\w-]+\.tsx['"]/))).toEqual([]);
    expect(careOnly(importing(/\/lib\/care\//))).toEqual([]);
  });
});
