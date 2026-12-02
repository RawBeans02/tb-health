#!/usr/bin/env node
// My care's browser tests (the plan's C10): build the sample as the alpha builds (docs/RUNBOOK.md 4:
// TBPH_CARE=true, TBPH_CHECK=false, not production), run the care Playwright project against it, then
// rebuild the other projects' fixture, the plain sample (npm run build:sample), so later test runs
// find it, after failed tests too. Not after a guard stop: the guard kills this script with the run,
// so dist/ keeps the care build (RUNBOOK 4 says what to run then). The tests answer the API with
// synthetic fixtures (tests/e2e/care/api.ts): no Worker, no account and no real data. Run it on its
// own guarded job:
//   GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash -c '. ~/.nvm/nvm.sh && nvm use >/dev/null && npm run test:care'
// Extra arguments go to Playwright, e.g. `npm run test:care -- tests/e2e/care/sheets.spec.ts`. The
// care project runs unless they name another: `npm run test:care -- --project=care-webkit` (also
// care-iphone and care-pixel, phase F).

import { spawnSync } from 'node:child_process';

const run = (command, args, env = {}) => spawnSync(command, args, { stdio: 'inherit', env: { ...process.env, ...env } }).status ?? 1;

const extra = process.argv.slice(2);
const projects = extra.some((arg) => arg.startsWith('--project')) ? [] : ['--project=care'];

// The alpha's switches (RUNBOOK 4): without Check, with My care, not production.
let status = run('npm', ['run', 'build:sample'], { TBPH_CARE: 'true', TBPH_CHECK: 'false', TBPH_PRODUCTION: '', SITE_URL: 'https://tbph-care-alpha.example.workers.dev' });
if (status === 0) status = run('npx', ['playwright', 'test', ...projects, ...extra]);
const rebuilt = run('npm', ['run', 'build:sample'], { TBPH_CARE: '', TBPH_CHECK: '' });
process.exit(status || rebuilt);
