// The scorer (brief, "The test set and the scorer"). Sends each test-set question to an endpoint
// and reports exact-match accuracy, "none" precision and recall, and a score per language and per
// kind. Writes chat/eval/results/<provider>-<date>.json (then -2, -3 for later runs that day).
//
//   node eval/score.mjs --in-process                    the stub, in this process: no server, no network
//   node eval/score.mjs --url http://127.0.0.1:8787     wrangler dev (the local stub)
//   node eval/score.mjs --url https://<the Worker's workers.dev address> --paid-ok
//
// The key stays in the Worker: this only calls the Worker's endpoint. A run against Claude costs
// money, so it needs --paid-ok, and a fourth Claude run in one day is refused (brief: at most 3
// full runs on Wed). The results hold IDs and outcomes, not the questions or the address.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scoreRun, isCorrect } from './metrics.mjs';

const MAX_CLAUDE_RUNS_PER_DAY = 3;
const here = (rel) => fileURLToPath(new URL(rel, import.meta.url));

function wholeNumber(name, value, min) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min) throw new Error(`${name} needs a whole number of at least ${min}. Nothing was sent.`);
  return n;
}

function parseArgs(argv) {
  const args = { url: null, inProcess: false, paidOk: false, delay: null, limit: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--url') args.url = argv[(i += 1)];
    else if (a === '--in-process') args.inProcess = true;
    else if (a === '--paid-ok') args.paidOk = true;
    else if (a === '--delay') args.delay = wholeNumber('--delay', argv[(i += 1)], 0);
    else if (a === '--limit') args.limit = wholeNumber('--limit', argv[(i += 1)], 1);
    else throw new Error(`Unknown option ${a}`);
  }
  if (!args.inProcess && !args.url) throw new Error('Give --in-process or --url <endpoint>.');
  return args;
}

/** A fetch-like caller: the Worker in this process (the stub, switched on, no key), or a URL. */
async function makeCaller(args) {
  if (args.inProcess) {
    const { handle } = await import('../src/index.ts');
    const env = { CHAT_ENABLED: 'on' }; // never a key: in process, only the stub answers
    return { kind: 'in-process', call: (path, init) => handle(new Request(`http://in-process${path}`, init), env) };
  }
  const base = new URL(args.url);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  return { kind: local ? 'local' : 'deployed', call: (path, init) => fetch(new URL(path, base), { ...init, cache: 'no-store' }) };
}

async function askOne(caller, question, lang) {
  const started = performance.now();
  let http = 0;
  let predicted = 'error';
  let status = null;
  try {
    const res = await caller.call('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, lang }),
    });
    http = res.status;
    const body = await res.json().catch(() => null);
    status = body?.status ?? null;
    if (http === 200 && status === 'answer' && typeof body.passage_id === 'string') predicted = body.passage_id;
    else if (http === 200 && status === 'none') predicted = 'none';
  } catch {
    status = 'network';
  }
  return { predicted, http, status, ms: Math.round(performance.now() - started) };
}

const pct = (x) => (x === null ? 'n/a' : `${(x * 100).toFixed(1)}%`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { questions: all } = JSON.parse(readFileSync(here('./testset.json'), 'utf8'));
  const questions = args.limit ? all.slice(0, args.limit) : all;
  const caller = await makeCaller(args);

  const health = await (await caller.call('/health', { method: 'GET' })).json();
  if (!health.ok) throw new Error('The health check did not answer ok.');
  if (!health.enabled) throw new Error('The Worker is switched off (health: enabled false). Nothing was sent.');
  const provider = health.provider;

  const date = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, the machine's local date
  const resultsDir = here('./results/');
  mkdirSync(resultsDir, { recursive: true });
  const sameDay = readdirSync(resultsDir).filter((f) => f.startsWith(`${provider}-${date}`) && f.endsWith('.json'));
  // A full run, or one that started and never finished, counts toward the day's limit; a --limit check doesn't.
  const fullRuns = sameDay.filter((f) => {
    const r = JSON.parse(readFileSync(resultsDir + f, 'utf8'));
    return r.testset?.size === r.testset?.of; // the placeholder carries it too
  }).length;
  if (provider === 'claude') {
    if (!args.paidOk) throw new Error('The Worker answers with Claude, which costs money: add --paid-ok to run. Nothing was sent.');
    if (!args.limit && fullRuns >= MAX_CLAUDE_RUNS_PER_DAY) {
      throw new Error(`${fullRuns} full Claude runs are already recorded for ${date}; the limit is ${MAX_CLAUDE_RUNS_PER_DAY}. Ask the lead. Nothing was sent.`);
    }
  }
  const delay = args.delay ?? (caller.kind === 'deployed' ? 500 : 0);

  // Claim the results file before the first question, so an interrupted paid run still counts.
  let file = `${provider}-${date}.json`;
  for (let n = 2; existsSync(resultsDir + file); n += 1) file = `${provider}-${date}-${n}.json`;
  const fullRun = questions.length === all.length;
  writeFileSync(resultsDir + file, JSON.stringify({ status: 'started', provider, date, testset: { size: questions.length, of: all.length } }, null, 2) + '\n');

  console.log(`Scoring ${questions.length} questions against the ${caller.kind} Worker (provider ${provider}, build ${health.build}).`);
  const startedAt = new Date().toISOString();
  const outcomes = new Map();
  for (const q of questions) {
    const outcome = await askOne(caller, q.question, q.lang === 'en' ? 'en' : 'fil');
    outcomes.set(q.id, outcome);
    const mark = isCorrect(q.expected, outcome.predicted) ? 'ok  ' : 'MISS';
    console.log(`${mark} ${q.id.padEnd(7)} ${outcome.predicted.padEnd(7)} expected ${q.expected.join(' | ')}${outcome.predicted === 'error' ? ` (http ${outcome.http}, ${outcome.status})` : ''}`);
    if (delay) await sleep(delay);
  }
  const metrics = scoreRun(questions, outcomes);

  const result = {
    status: 'done',
    provider,
    endpoint: caller.kind,
    build: health.build,
    passages: health.passages,
    date,
    started_at: startedAt,
    finished_at: new Date().toISOString(),
    testset: { size: questions.length, of: all.length },
    full_run: fullRun,
    full_run_of_the_day: fullRun ? fullRuns + 1 : null,
    metrics,
    items: questions.map((q) => {
      const o = outcomes.get(q.id);
      return { id: q.id, lang: q.lang, kind: q.kind, expected: q.expected, predicted: o.predicted, correct: isCorrect(q.expected, o.predicted), http: o.http, ms: o.ms };
    }),
  };
  writeFileSync(resultsDir + file, JSON.stringify(result, null, 2) + '\n');

  console.log('');
  console.log(`Exact-match accuracy: ${metrics.correct}/${metrics.total} = ${pct(metrics.accuracy)}`);
  console.log(`"none": precision ${pct(metrics.none.precision)} (${metrics.none.correct}/${metrics.none.predicted}), recall ${pct(metrics.none.recall)} (${metrics.none.correct}/${metrics.none.expected})`);
  console.log(`Errors (off, provider error, bad reply): ${metrics.errors}`);
  for (const [lang, g] of Object.entries(metrics.byLang)) console.log(`  ${lang.padEnd(8)} ${g.correct}/${g.total} = ${pct(g.accuracy)}`);
  for (const [kind, g] of Object.entries(metrics.byKind)) console.log(`  ${kind.padEnd(11)} ${g.correct}/${g.total} = ${pct(g.accuracy)}`);
  console.log(`Wrote eval/results/${file}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(2);
});
