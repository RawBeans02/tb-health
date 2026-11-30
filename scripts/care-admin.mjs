#!/usr/bin/env node
// My care's admin tasks on the alpha, through the API, so each one is audited as the admin's
// (RUNBOOK 3, steps 10 and 11; MY-CARE-PLAN 5.3). There is no admin page yet: this is its stand-in.
// The owner runs it in their own Terminal. It asks for the admin's PIN, the seed's setup secret
// and the test code where each is needed, without echo: never from the command line, the
// environment or a file, and it never prints them. Made-up numbers only (the alpha's allow-list, T18).
//
//   node scripts/care-admin.mjs <site> <admin number> first-pin            the admin's first PIN, set with the seed's setup secret
//   node scripts/care-admin.mjs <site> <admin number> allow <number> <label>   a tester's made-up number on the allow-list
//   node scripts/care-admin.mjs <site> <admin number> invite <number> <facility id>   a health worker's invitation; prints its code
//   node scripts/care-admin.mjs <site> <admin number> workers               the health workers, verified or not
//   node scripts/care-admin.mjs <site> <admin number> verify <user id> "<how it was checked>"   shows the name and facility; verifies on a yes
//   node scripts/care-admin.mjs <site> <admin number> suspend <user id>      a health worker suspended; their sessions end
//   node scripts/care-admin.mjs <site> <admin number> invitations            the invitations: open, used, revoked or expired
//   node scripts/care-admin.mjs <site> <admin number> revoke <invitation id> an invitation's code no longer signs anyone up
//   node scripts/care-admin.mjs <site> <admin number> disallow <number>      a number off the allow-list: no new codes or sign-ups
//   node scripts/care-admin.mjs <site> <admin number> erase <number>         shows the number; on a yes, erases its account as its own deletion would
//
// <site> is the alpha's address, https://tbph-care-alpha.<account-subdomain>.workers.dev. Each run
// logs in, does its one task and logs out. Exit 1: the API refused (its answer is shown, never a
// secret). Exit 2: the command is wrong.
// - **Wrong PINs:** each log-in says how many wrong PINs were tried on the admin's number since the
//   last one, which it clears.
// - **The code step:** after a number's third lockout, a log-in needs a code too (T24), so the
//   script asks for one (review TB-R12).
// suspend, invitations, revoke and disallow stand in for the admin page's containment and
// off-boarding (RUNBOOK 7 and 9; review TB-R13), and erase for a tester who must not come back
// (review TB-R14): disallow first, then erase.
import { isMain } from './is-main.mjs';

const PHONE = /^\+639\d{9}$/;
const PIN = /^\d{6}$/;
/** A user's or an invitation's id, as `workers` or `invitations` prints it. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export class Refused extends Error {}

/** One API call as the pages make it: JSON, the site's own Origin, the session cookie if any. */
export function client(site, fetcher = fetch) {
  let cookie = '';
  const call = async (method, path, body) => {
    const headers = { Origin: site };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const response = await fetcher(`${site}/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
    const set = response.headers.getSetCookie().find((c) => c.startsWith('__Host-tbph.session_token=') && !/Max-Age=0/i.test(c));
    if (set) cookie = set.slice(0, set.indexOf(';'));
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: response.status, json };
  };
  const expect = async (status, what, method, path, body) => {
    const answer = await call(method, path, body);
    if (answer.status !== status) throw new Refused(`${what}: the API answered ${answer.status}${answer.json?.error ? ` ${JSON.stringify(answer.json.error)}` : ''}`);
    return answer.json;
  };
  return { call, expect, signedIn: () => cookie !== '' };
}

const refusal = (what, answer) => new Refused(`${what}: the API answered ${answer.status}${answer.json?.error ? ` ${JSON.stringify(answer.json.error)}` : ''}`);

/**
 * The admin's log-in. After the number's third lockout it needs a code as well (T24). The script
 * then asks for a log-in code and tries once more with it (review TB-R12). It says how many wrong
 * PINs were tried since the last log-in, which this one clears, so a guess isn't missed.
 */
async function logIn(api, admin, pin, { ask, say }) {
  let answer = await api.call('POST', '/auth/login', { phone: admin, pin });
  if (answer.status === 401 && answer.json?.error?.code === 'code_needed') {
    await api.expect(202, 'a log-in code', 'POST', '/auth/code', { phone: admin, purpose: 'login' });
    say("The admin's number needs a code to log in, after repeated wrong PINs.");
    const code = await ask('The log-in code (the test code, in the alpha): ');
    answer = await api.call('POST', '/auth/login', { phone: admin, pin, code });
  }
  if (answer.status !== 200) throw refusal("the admin's log-in", answer);
  const tries = Number(answer.json?.wrong_pin_tries ?? 0);
  if (tries > 0) say(`${tries} wrong PIN ${tries === 1 ? 'try' : 'tries'} on the admin's number since its last log-in. If they weren't yours, someone may be guessing: see RUNBOOK 7.`);
}

/**
 * The tasks. `ask(question)` returns what the owner typed, unechoed. Each task but first-pin logs
 * in as the admin and out again; `say` gets what to print.
 */
export async function run(site, admin, command, args, { ask, say, fetcher = fetch }) {
  const api = client(site, fetcher);
  if (command === 'first-pin') {
    // The seed's one-time setup secret, never a code (review TB-R3).
    const secret = await ask('The setup secret the seed printed: ');
    const pin = await ask('The admin\'s new PIN (6 digits): ');
    if (!PIN.test(pin) || (await ask('The same PIN again: ')) !== pin) throw new Refused('the PINs are not 6 digits, or not the same');
    const setup = await api.call('POST', '/auth/admin-setup', { phone: admin, secret, pin });
    if (setup.status === 401 && setup.json?.error?.code === 'invalid_code') {
      throw new Refused("the admin's first PIN: the API answered 401 invalid_code. The setup secret is wrong, already used or more than an hour old, or the admin already has a PIN: seed the admin again for a new secret (RUNBOOK 3, step 12)");
    }
    if (setup.status !== 204) throw refusal("the admin's first PIN", setup);
    say('The admin has a PIN now. Log in with it: node scripts/care-admin.mjs <site> <admin number> workers');
    return;
  }
  const pin = await ask("The admin's PIN: ");
  await logIn(api, admin, pin, { ask, say });
  try {
    if (command === 'allow') {
      const [number, label] = args;
      await api.expect(200, 'the allow-list', 'POST', '/admin/allowlist', { phone: number, label });
      say(`${number} is on the allow-list as "${label}".`);
    } else if (command === 'invite') {
      const [number, facility] = args;
      const made = await api.expect(201, 'the invitation', 'POST', '/admin/invitations', { phone: number, facility_id: facility });
      say(`Invitation for ${number}: ${made.code}. Give it to the tester in person; it lasts 7 days and works once, for that number.`);
    } else if (command === 'workers') {
      const list = await api.expect(200, 'the health workers', 'GET', '/admin/workers');
      const workers = Array.isArray(list?.workers) ? list.workers : [];
      if (workers.length === 0) say('No health workers yet.');
      for (const w of workers) say(`${w.id}  ${w.verified ? 'verified' : 'NOT verified'}${w.suspended ? ', suspended' : ''}  ${w.display_name ?? ''}  ${w.facility_id ?? ''}`);
    } else if (command === 'verify') {
      // Verified under the name the admin checked (review TB-R9). The script shows the current
      // name and facility and asks for a yes. The API refuses if the name changes after that.
      const [uid, note] = args;
      const list = await api.expect(200, 'the health workers', 'GET', '/admin/workers');
      const worker = (Array.isArray(list?.workers) ? list.workers : []).find((w) => w.id === uid);
      if (!worker) throw new Refused(`no health worker has the id ${uid}: see \`workers\``);
      say(`${uid} is "${worker.display_name}" at ${worker.facility_id}, ${worker.verified ? 'already verified' : 'not verified yet'}.`);
      if ((await ask('Is that the name and facility you checked? Type yes to verify: ')).trim().toLowerCase() !== 'yes') throw new Refused('not verified: the name and facility were not confirmed');
      const answer = await api.call('POST', `/admin/workers/${encodeURIComponent(uid)}/verify`, { note, display_name: worker.display_name });
      if (answer.status === 409 && answer.json?.error?.code === 'name_changed') throw new Refused('not verified: the worker changed their name just now. Check the new name, then run verify again');
      if (answer.status !== 200) throw refusal('the verification', answer);
      say(`${uid} is verified, as "${worker.display_name}".`);
    } else if (command === 'suspend') {
      const [uid] = args;
      const answer = await api.call('POST', `/admin/workers/${encodeURIComponent(uid)}/suspend`, {});
      // A retry for a worker already suspended still ends their sessions (routes/admin.ts).
      if (answer.status === 200) say(`${uid} is suspended, and their sessions have ended.`);
      else if (answer.status === 409 && answer.json?.error?.code === 'already_suspended') say(`${uid} was already suspended. Their sessions were ended again.`);
      else throw refusal('the suspension', answer);
    } else if (command === 'invitations') {
      const list = await api.expect(200, 'the invitations', 'GET', '/admin/invitations');
      const invitations = Array.isArray(list?.invitations) ? list.invitations : [];
      if (invitations.length === 0) say('No invitations.');
      for (const i of invitations) say(`${i.id}  ${i.state}  ${i.phone}  ${i.facility_id}  until ${i.expires_at}`);
    } else if (command === 'revoke') {
      const [id] = args;
      await api.expect(200, 'the revocation', 'POST', `/admin/invitations/${encodeURIComponent(id)}/revoke`, {});
      say(`Invitation ${id} is revoked: its code no longer signs anyone up.`);
    } else if (command === 'disallow') {
      const [number] = args;
      await api.expect(200, 'the allow-list', 'POST', '/admin/allowlist/remove', { phone: number });
      say(`${number} is off the allow-list: it gets no new codes or sign-ups. An account it already has still logs in with its PIN until erase deletes it (RUNBOOK 9).`);
    } else if (command === 'erase') {
      // The account goes as its own deletion would take it, with the admin named in the audit rows
      // (alpha only; review TB-R14). The script shows the number and erases only on a typed yes.
      const [number] = args;
      say(`${number}: its account will be erased, as its own deletion would erase it: the record or the health worker's account, the shares and the sessions. This can't be undone.`);
      if ((await ask('Is that the number? Type yes to erase its account: ')).trim().toLowerCase() !== 'yes') throw new Refused('not erased: the number was not confirmed');
      const answer = await api.call('POST', '/admin/accounts/erase', { phone: number });
      if (answer.status === 404 && answer.json?.error?.code === 'not_found') throw new Refused(`not erased: the API answered 404 not_found: no account has the number ${number}, or the site isn't the alpha (erase is the alpha's only)`);
      if (answer.status === 403 && answer.json?.error?.code === 'wrong_role') throw new Refused(`not erased: ${number} is an admin's number, and an admin's account isn't erased this way`);
      if (answer.status !== 200) throw refusal('the erase', answer);
      const role = answer.json?.role ?? 'an unfinished sign-up';
      say(`${number}'s account (${role}, ${answer.json?.id}) is erased: its sessions have ended, and its PIN no longer logs in. The allow-list is as it was: disallow takes the number off it.`);
    }
  } finally {
    if (api.signedIn()) await api.call('POST', '/auth/logout', {});
  }
}

/** What's wrong with the command line, or null. Secrets never come from it. */
export function usageProblem(site, admin, command, args) {
  let url = null;
  try {
    url = new URL(site ?? '');
  } catch {
    url = null;
  }
  if (!url || url.origin !== site || !(url.protocol === 'https:' || url.hostname === '127.0.0.1')) return 'the site must be the alpha\'s address, https://… with nothing after it';
  if (!PHONE.test(admin ?? '')) return "the admin's number must be +639 and 9 digits";
  const shapes = { 'first-pin': 0, allow: 2, invite: 2, workers: 0, verify: 2, suspend: 1, invitations: 0, revoke: 1, disallow: 1, erase: 1 };
  if (!(command in shapes)) return `the command must be one of: ${Object.keys(shapes).join(', ')}`;
  if (args.length !== shapes[command]) return `${command} takes ${shapes[command]} more argument(s)`;
  if ((command === 'allow' || command === 'invite' || command === 'disallow' || command === 'erase') && !PHONE.test(args[0])) return 'the number must be +639 and 9 digits (a made-up one)';
  if ((command === 'verify' || command === 'suspend' || command === 'revoke') && !ID.test(args[0])) return 'the id must be letters, digits, - or _, as `workers` or `invitations` prints it';
  return null;
}

/** Reads one line from the terminal without echo, or one line of piped input. */
function askUnechoed(question) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    process.stderr.write(question);
    if (!input.isTTY) {
      let buffer = '';
      const onData = (chunk) => {
        buffer += chunk;
        const end = buffer.indexOf('\n');
        if (end < 0) return;
        input.off('data', onData);
        input.pause();
        input.unshift(buffer.slice(end + 1));
        process.stderr.write('\n');
        resolve(buffer.slice(0, end).replace(/\r$/, ''));
      };
      input.setEncoding('utf8');
      input.on('data', onData);
      input.resume();
      input.once('end', () => reject(new Refused('no answer was typed')));
      return;
    }
    let typed = '';
    input.setRawMode(true);
    input.setEncoding('utf8');
    input.resume();
    const onKey = (key) => {
      if (key === '\u0003') {
        input.setRawMode(false);
        process.exit(130);
      }
      if (key === '\r' || key === '\n') {
        input.off('data', onKey);
        input.setRawMode(false);
        input.pause();
        process.stderr.write('\n');
        resolve(typed);
        return;
      }
      if (key === '\u007f') typed = typed.slice(0, -1);
      else typed += key;
    };
    input.on('data', onKey);
  });
}

async function main() {
  const [site, admin, command, ...args] = process.argv.slice(2);
  const problem = usageProblem(site, admin, command, args);
  if (problem) {
    console.error(`care-admin: ${problem}. See the top of scripts/care-admin.mjs.`);
    process.exit(2);
  }
  try {
    await run(site, admin, command, args, { ask: askUnechoed, say: (line) => console.log(line) });
  } catch (error) {
    console.error(`care-admin: ${error instanceof Refused ? error.message : `the request failed (${error.message})`}`);
    process.exit(1);
  }
}

if (isMain(import.meta.url)) await main();
