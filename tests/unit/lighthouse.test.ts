// scripts/lighthouse.mjs: with no pages given, it audits the pages this build has and names the
// rest. A build without Check has no /check, which Lighthouse would otherwise audit as the 404.
// Then the colour scheme (step 15.7): the launch switch, the report names, and reading the
// scheme back from a screenshot. Then the browser (step 17): a taken debugging port stops the
// run, and a report names the browser it ran in.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ALL, PLAYWRIGHT_BLINK_SETTINGS, builtPages, portFree, reportBrowser, reportName, schemeArg, schemeOf } from '../../scripts/lighthouse.mjs';

describe('lighthouse: the default pages', () => {
  const dist = mkdtempSync(join(tmpdir(), 'tbph-lighthouse-'));
  afterAll(() => rmSync(dist, { recursive: true, force: true }));
  const write = (file: string) => {
    mkdirSync(dirname(join(dist, file)), { recursive: true });
    writeFileSync(join(dist, file), '');
  };

  it('are the ones dist/ has a file for: without check.html, all but /check', () => {
    for (const file of ['index.html', 'places.html', 'place/bangued-rural-health-unit-abra.html', 'learn.html', 'data.html', 'about.html', 'install.html', 'fil.html', 'fil/places.html', '404.html']) write(file);
    expect(builtPages(dist)).toEqual({ pages: ALL.filter((page) => page !== '/check'), skipped: ['/check'] });
    write('check.html');
    expect(builtPages(dist)).toEqual({ pages: ALL, skipped: [] });
  });

  it('are none when nothing was built', () => {
    expect(builtPages(join(dist, 'missing'))).toEqual({ pages: [], skipped: ALL });
  });
});

describe('lighthouse: the colour scheme', () => {
  it('launches the browser preferring dark with --dark, and light without it, never the system appearance', () => {
    expect(schemeArg(true)).toBe(`--blink-settings=${PLAYWRIGHT_BLINK_SETTINGS},preferredColorScheme=0`);
    expect(schemeArg(false)).toBe(`--blink-settings=${PLAYWRIGHT_BLINK_SETTINGS},preferredColorScheme=1`);
  });

  it("keeps Playwright's own headless Blink settings, which the switch replaces", () => {
    // Every --blink-settings Playwright's launcher passes, wherever its bundle keeps them.
    const lib = join('node_modules', 'playwright-core', 'lib');
    const found = new Set<string>();
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (entry.name.endsWith('.js')) for (const m of readFileSync(path, 'utf8').matchAll(/"--blink-settings=([^"]*)"/g)) found.add(m[1]);
      }
    };
    walk(lib);
    expect([...found]).toEqual([PLAYWRIGHT_BLINK_SETTINGS]);
  });

  it('names each report by page, then .desktop and .dark', () => {
    expect(reportName('/')).toBe('home.json');
    expect(reportName('/fil/places', { dark: true })).toBe('fil_places.dark.json');
    expect(reportName('/place/bangued-rural-health-unit-abra', { desktop: true, dark: true })).toBe('place_bangued-rural-health-unit-abra.desktop.dark.json');
    expect(reportName('/about', { desktop: true })).toBe('about.desktop.json');
  });

  it("reads the scheme from a screenshot's mean luminance, and neither in between", () => {
    // The probe's final screenshots of /about on 12 Nov 2026: 232 light, 40 dark.
    expect([schemeOf(232), schemeOf(160), schemeOf(40), schemeOf(100)]).toEqual(['light', 'light', 'dark', 'dark']);
    expect([schemeOf(101), schemeOf(130), schemeOf(159)]).toEqual([null, null, null]);
  });
});

// On 19 Nov 2026 a browser Lighthouse had launched itself outlived a guard stop, answered every
// later run on the debugging port and drew them in the Mac's appearance (AUDIT-build.md, step 17).
describe('lighthouse: the browser it measures with', () => {
  it('stops on a debugging port something already listens on, and takes it once free', async () => {
    const holder = createServer();
    await new Promise<void>((resolve) => holder.listen(0, '127.0.0.1', resolve));
    const { port } = holder.address() as AddressInfo;
    await expect(portFree(port)).rejects.toThrow(`port ${port} is taken`);
    await new Promise((resolve) => holder.close(resolve));
    await expect(portFree(port)).resolves.toBeUndefined();
  });

  it("reads the browser a report ran in: Playwright's headless build, a headed one, or none", () => {
    // environment.hostUserAgent as Lighthouse 13.5.0 wrote it: 15.7's reports, and the stray's of 19 Nov.
    const host = (browser: string) => ({ environment: { hostUserAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ${browser} Safari/537.36` } });
    expect(reportBrowser(host('HeadlessChrome/156.0.8078.4'))).toBe('HeadlessChrome/156.0.8078.4');
    expect(reportBrowser(host('Chrome/156.0.0.0'))).toBe('Chrome/156.0.0.0');
    expect(reportBrowser({ environment: {} })).toBeNull();
    expect(reportBrowser({})).toBeNull();
  });
});
