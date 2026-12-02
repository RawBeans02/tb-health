// The data for My care's pages against the real Worker (MY-CARE-PLAN 8.4), put in through the API
// as the API suite does it (tests/api/helpers.ts): the seeded admin's first PIN with the seed's
// one-time setup secret (run.sh, scripts/care-seed-admin.mjs), the allow-list, an invitation and
// the verification. Every request goes to the Worker run.sh started, from its own origin as the
// pages send them; nothing here reads or writes its D1. Made-up data only (CLAUDE.md): numbers in
// the +6390000008NN range, which no other suite uses, "Sample" names and made-up PINs.

/** The Worker's origin, which serves the pages too; set by run.sh. Without it the specs skip. */
export const BASE = process.env.TBPH_CARE_REAL_BASE ?? '';

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is unset: run these tests with npm run test:care-real`);
  return value;
};

/** The alpha's stand-in for a texted code (T18), from the made-up secrets run.sh gives the Worker. */
export const testCode = (): string => need('CARE_REAL_TEST_CODE');

export const PIN = '135790';
/** A wrong PIN: tests/e2e/care/fixtures.ts and run.sh's T10 check look for it too. */
export const WRONG_PIN = '975310';

/** A made-up person: the number as the API takes it, and as a person types it. */
export interface Person {
  phone: string;
  typed: string;
  name: string;
}
export const PATIENT: Person = { phone: '+639000000801', typed: '0900 000 0801', name: 'Sample Patient Real' };
export const WORKER: Person = { phone: '+639000000802', typed: '0900 000 0802', name: 'Sample Nurse Real' };
/**
 * correct.spec.ts's own patient and health worker. Playwright runs that file before flows.spec.ts,
 * whose flow 2 signs up 802 from the page and must find no account there; 808 is flow 5's unknown
 * number and 809 the admin (run.sh).
 */
export const CORRECT_PATIENT: Person = { phone: '+639000000803', typed: '0900 000 0803', name: 'Sample Patient Correct' };
export const CORRECT_WORKER: Person = { phone: '+639000000804', typed: '0900 000 0804', name: 'Sample Nurse Correct' };
/** A facility in the sample list, so the share sheet can name it. */
export const FACILITY = 'bangued-rural-health-unit-abra';
/** The medicine the patient adds in flow 1, which the export holds in flow 3. */
export const MEDICINE = { name: 'Sample tablet', amount: '1 tablet', time: '07:00' };

interface Answer {
  status: number;
  json: any;
  cookie: string;
}

async function api(method: string, path: string, body?: unknown, cookie?: string): Promise<Answer> {
  const response = await fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: { Origin: BASE, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  const set = response.headers.getSetCookie().find((line) => line.startsWith('__Host-tbph.session_token=') && !/Max-Age=0/i.test(line));
  return { status: response.status, json, cookie: set ? set.slice(0, set.indexOf(';')) : '' };
}

async function expectStatus(want: number, what: string, method: string, path: string, body?: unknown, cookie?: string): Promise<Answer> {
  const answer = await api(method, path, body, cookie);
  if (answer.status !== want) throw new Error(`${what}: ${answer.status} ${JSON.stringify(answer.json)}`);
  return answer;
}

/** A log-in through the API, for seeding only. Returns the session's Cookie value, or '' if refused. */
export async function logIn(phone: string, pin = PIN): Promise<string> {
  const answer = await api('POST', '/auth/login', { phone, pin });
  return answer.status === 200 ? answer.cookie : '';
}

/**
 * The seeded admin, signed in: its first PIN set with the seed's one-time setup secret if it has
 * none yet (review TB-R3), then a log-in, as tests/api/helpers.ts adminCookie does.
 */
export async function adminCookie(): Promise<string> {
  const phone = need('CARE_REAL_ADMIN_PHONE');
  const first = await logIn(phone);
  if (first) return first;
  await expectStatus(204, "the admin's first PIN", 'POST', '/auth/admin-setup', { phone, secret: need('CARE_REAL_ADMIN_SETUP'), pin: PIN });
  const cookie = await logIn(phone);
  if (!cookie) throw new Error("the admin's log-in was refused");
  return cookie;
}

/** Puts a made-up number on the allow-list, as an admin does (alpha and local only). */
export async function allowList(admin: string, phone: string): Promise<void> {
  await expectStatus(200, 'allow-list', 'POST', '/admin/allowlist', { phone, label: 'care-real test' }, admin);
}

/** An invitation for a health worker's number, allow-listed too. Returns the code as people see it. */
export async function invite(admin: string, person: Person): Promise<string> {
  const made = await expectStatus(201, 'invitation', 'POST', '/admin/invitations', { phone: person.phone, facility_id: FACILITY }, admin);
  await allowList(admin, person.phone);
  return made.json.code as string;
}

/** The admin verifies a health worker under the name GET /admin/workers shows (review TB-R9), as care-admin.mjs verify does. */
export async function verify(admin: string, person: Person): Promise<void> {
  const list = await expectStatus(200, 'the health workers', 'GET', '/admin/workers', undefined, admin);
  const worker = (list.json.workers as { id: string; display_name: string }[]).find((row) => row.display_name === person.name);
  if (!worker) throw new Error(`no health worker named ${person.name}`);
  await expectStatus(200, 'verify', 'POST', `/admin/workers/${worker.id}/verify`, { note: "Called the facility's listed number", display_name: worker.display_name }, admin);
}

/**
 * Signs up a made-up patient, or a health worker with an invitation (`invitation`), through the
 * API: the allow-list (an invitation puts the number on it), a code, then sign-up and a log-in.
 * Run only after a log-in has found no account. Returns the session's cookie.
 */
async function signUp(admin: string, person: Person, invitation?: string): Promise<string> {
  if (!invitation) await allowList(admin, person.phone);
  await expectStatus(202, 'sign-up code', 'POST', '/auth/code', { phone: person.phone, purpose: 'signup' });
  const role = invitation ? { role: 'worker', invite_code: invitation } : { role: 'patient' };
  const body = { phone: person.phone, code: testCode(), ...role, display_name: person.name, pin: PIN, consent: { notice_version: 'care-draft-1' }, adult: true, lang: 'en' };
  await expectStatus(201, 'sign-up', 'POST', '/auth/signup', body);
  // The log-in before this counted a wrong try for the number, as for any number (T20). A right
  // PIN clears it, so the page's own log-in goes on with no wrong-tries notice (T24).
  const cookie = await logIn(person.phone);
  if (!cookie) throw new Error(`${person.name}'s log-in was refused`);
  return cookie;
}

/** A made-up patient signed in through the API: a log-in if the number has an account, else sign-up. Returns the session's cookie. */
export async function patientSession(admin: string, person: Person): Promise<string> {
  return (await logIn(person.phone)) || signUp(admin, person);
}

/**
 * A made-up health worker signed in through the API and verified: a log-in if the number has an
 * account, else an invitation and sign-up; then the admin's verification if it's still due.
 * Returns the session's cookie.
 */
export async function workerSession(admin: string, person: Person): Promise<string> {
  const cookie = (await logIn(person.phone)) || (await signUp(admin, person, await invite(admin, person)));
  const status = await expectStatus(200, "the health worker's status", 'GET', '/worker', undefined, cookie);
  if (!status.json.verified) await verify(admin, person);
  return cookie;
}

/** The patient shares their record with the health worker by the worker's own code, as the share sheet does (POST /care/shares). */
export async function share(patient: string, worker: string): Promise<void> {
  const code = (await expectStatus(200, "the health worker's code", 'GET', '/worker', undefined, worker)).json.share_code as string;
  const made = await api('POST', '/care/shares', { worker_code: code }, patient);
  if (made.status !== 200 && made.status !== 201) throw new Error(`share: ${made.status} ${JSON.stringify(made.json)}`);
}

/**
 * The patient flow 1 makes in the page, with its medicine: made here through the API only when
 * a test runs without flow 1 before it (a WebKit group of its own). Returns the session's cookie.
 */
export async function ensurePatient(admin: string): Promise<string> {
  const cookie = await patientSession(admin, PATIENT);
  const record = await expectStatus(200, 'the record', 'GET', '/care', undefined, cookie);
  if (!JSON.stringify(record.json).includes(MEDICINE.name)) {
    await expectStatus(201, 'medicine', 'POST', '/care/medicines', { name: MEDICINE.name, amount: MEDICINE.amount, times: [MEDICINE.time] }, cookie);
  }
  return cookie;
}
