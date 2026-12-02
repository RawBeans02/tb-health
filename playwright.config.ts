import { defineConfig, devices } from '@playwright/test';
import { testPort } from './scripts/test-port.mjs';

// Browser tests run against a built dist/ of the 93-row sample, which they count on ('93
// centers'): run `npm run build:sample` first, and again after build:synthetic or
// build:worst-case. (`npm run build` is the shipped list, for the budgets and the link check.)
// dist/ is served the way the host serves it, on this checkout's own port (scripts/test-port.mjs:
// 43000–43999 from its path, or TBPH_TEST_PORT), so a server an earlier run left running, which
// later runs reuse outside CI, is always this checkout's. On the 8 GB Mac run one project per
// guarded job (PLAN §5): chromium, webkit, pwa (the service worker's own project, step 11),
// iphone and pixel (the @phone smoke set); no-check runs through `npm run test:no-check`, which
// builds without Check, then the sample again:
//   GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash -c '. ~/.nvm/nvm.sh && nvm use >/dev/null && npm run test:e2e -- --project=chromium'
// My care's tests (tests/e2e/care/) run against a care build through `npm run test:care`, which
// builds the sample with TBPH_CARE=true, runs the care project, then builds the sample again. Its
// other projects are care-webkit, care-iphone and care-pixel, one per guarded job:
// `npm run test:care -- --project=care-webkit`. The same pages against the real Worker
// (tests/e2e/care-real/) run through `npm run test:care-real`, which starts the Worker on a fresh
// local D1, serving the care build and the API at one origin, and sets TBPH_CARE_REAL_BASE to it:
// projects care-real and care-real-webkit.
const port = testPort();
const careReal = process.env.TBPH_CARE_REAL_BASE;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: Number(process.env.E2E_WORKERS ?? 1),
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    // The service worker has its own project (pwa); elsewhere it would serve saved pages.
    serviceWorkers: 'block',
    // Never the machine's real location: a fixed synthetic point, and no permission
    // unless a test grants it.
    geolocation: { latitude: 14.6, longitude: 121.0 },
    permissions: [],
    locale: 'en-PH',
    timezoneId: 'Asia/Manila',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /(pwa|no-check|phone)\.spec\.ts|[\\/]care(-real)?[\\/]/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: /(pwa|no-check|phone)\.spec\.ts|[\\/]care(-real)?[\\/]/ },
    { name: 'pwa', use: { ...devices['Desktop Chrome'], serviceWorkers: 'allow' }, testMatch: /pwa\.spec\.ts/ },
    // Against a build without Check (Q9): run through `npm run test:no-check`, which builds it.
    { name: 'no-check', use: { ...devices['Desktop Chrome'] }, testMatch: /no-check\.spec\.ts/ },
    // Against a build with My care (TBPH_CARE=true), its API answered by synthetic fixtures: run
    // through `npm run test:care`, which builds it.
    // Chromium's fake camera, allowed, for My patients' scanner (phase D, D11): a test pattern with no
    // QR in it, so the tests read codes through a stand-in BarcodeDetector. Real scanning is
    // checked on phones (MY-CARE-PLAN 8.6).
    {
      name: 'care',
      use: {
        ...devices['Desktop Chrome'],
        permissions: ['camera'],
        launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
      },
      testMatch: /[\\/]care[\\/].*\.spec\.ts/,
    },
    // The same care tests on WebKit (MY-CARE-PLAN 8.4: Chromium and WebKit; phase F, G1). WebKit has
    // no fake camera, so the scanner's tests stay on Chromium, and each says so where it skips.
    { name: 'care-webkit', use: { ...devices['Desktop Safari'] }, testMatch: /[\\/]care[\\/].*\.spec\.ts/ },
    // The @phone set of the care tests on phone settings (phase F, G2): logging in, the record, sheets
    // with Save in view, and a health worker's list. Emulated, so the real-phone checks (8.6) stand.
    { name: 'care-iphone', use: { ...devices['iPhone 13'] }, grep: /@phone/, testMatch: /[\\/]care[\\/].*\.spec\.ts/ },
    { name: 'care-pixel', use: { ...devices['Pixel 7'] }, grep: /@phone/, testMatch: /[\\/]care[\\/].*\.spec\.ts/ },
    // My care's pages against the real Worker (tests/e2e/care-real/): no stub, every /api request
    // reaches it. Run through `npm run test:care-real`, which serves pages and API at TBPH_CARE_REAL_BASE,
    // over https with a certificate made for the run, which the browser takes unchecked; without
    // it the specs skip. Chromium, then WebKit as its own guarded job.
    { name: 'care-real', use: { ...devices['Desktop Chrome'], baseURL: careReal ?? 'https://127.0.0.1:8793', ignoreHTTPSErrors: true }, testMatch: /[\\/]care-real[\\/].*\.spec\.ts/ },
    { name: 'care-real-webkit', use: { ...devices['Desktop Safari'], baseURL: careReal ?? 'https://127.0.0.1:8793', ignoreHTTPSErrors: true }, testMatch: /[\\/]care-real[\\/].*\.spec\.ts/ },
    // Real phone settings (user agent, touch, screen) on the @phone smoke set (audit B42).
    { name: 'iphone', use: { ...devices['iPhone 13'] }, grep: /@phone/, testIgnore: /(pwa|no-check)\.spec\.ts|[\\/]care(-real)?[\\/]/ },
    { name: 'pixel', use: { ...devices['Pixel 7'] }, grep: /@phone/, testIgnore: /(pwa|no-check)\.spec\.ts|[\\/]care(-real)?[\\/]/ },
  ],
  // A run against the real Worker needs no static server: the Worker serves the pages (care-real).
  webServer: careReal
    ? undefined
    : {
        command: `node scripts/serve-dist.mjs --port ${port}`,
        url: `http://127.0.0.1:${port}/`,
        reuseExistingServer: !process.env.CI,
      },
});
