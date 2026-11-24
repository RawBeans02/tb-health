#!/usr/bin/env node
// My care's admin tasks on the alpha, through the API, so each one is audited as the admin's
// (RUNBOOK 3, steps 10 and 11; MY-CARE-PLAN 5.3). There is no admin page yet: this is its stand-in.
// The owner runs it in their own Terminal. It asks for the admin's PIN, and for the test code where
// one is needed, without echo: never from the command line, the environment or a file, and it never
// prints them. Made-up numbers only (the alpha's allow-list, T18).
//
//   node scripts/care-admin.mjs <site> <admin number> first-pin            the admin's first PIN, set with the test code
//   node scripts/care-admin.mjs <site> <admin number> allow <number> <label>   a tester's made-up number on the allow-list
//   node scripts/care-admin.mjs <site> <admin number> invite <number> <facility id>   a health worker's invitation; prints its code
//   node scripts/care-admin.mjs <site> <admin number> workers               the health workers, verified or not
//   node scripts/care-admin.mjs <site> <admin number> verify <user id> "<how it was checked>"
//
// <site> is the alpha's address, https://tbph-care-alpha.<account-subdomain>.workers.dev. Each run
// logs in, does its one task and logs out. Exit 1: the API refused (its answer is shown, never a
// secret). Exit 2: the command is wrong.
import { isMain } from './is-main.mjs';

const PHONE = /^\+639\d{9}$/;
const PIN = /^\d{6}$/;

export class Refused extends Error {}

/** One API call as the pages make it: JSON, the site's own Origin, the session cookie if any. */
export function client(site, fetcher = fetch) {
  let cookie = '';
  const call = async (method, path, body) => {
    const headers = { Origin: site };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const response = await fetcher(`${site}/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
    const set = response.headers.getSetCookie().find((c) => c.startsWith('__Secure-tbph.session_token=') && !/Max-Age=0/i.test(c));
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

/**
 * The tasks. `ask(question)` returns what the owner typed, unechoed. Each task but first-pin logs
 * in as the admin and out again; `say` gets what to print.
 */
export async function run(site, admin, command, args, { ask, say, fetcher = fetch }) {
  const api = client(site, fetcher);
  if (command === 'first-pin') {
    await api.expect(202, 'a reset code', 'POST', '/auth/code', { phone: admin, purpose: 'reset' });
    const code = await ask('The test code: ');
    const pin = await ask('The admin\'s new PIN (6 digits): ');
    if (!PIN.test(pin) || (await ask('The same PIN again: ')) !== pin) throw new Refused('the PINs are not 6 digits, or not the same');
    await api.expect(204, "the admin's first PIN", 'POST', '/auth/reset-pin', { phone: admin, code, pin });
    say('The admin has a PIN now. Log in with it: node scripts/care-admin.mjs <site> <admin number> workers');
    return;
  }
  const pin = await ask("The admin's PIN: ");
  await api.expect(200, "the admin's log-in", 'POST', '/auth/login', { phone: admin, pin });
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
      const [uid, note] = args;
      await api.expect(200, 'the verification', 'POST', `/admin/workers/${encodeURIComponent(uid)}/verify`, { note });
      say(`${uid} is verified.`);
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
  const shapes = { 'first-pin': 0, allow: 2, invite: 2, workers: 0, verify: 2 };
  if (!(command in shapes)) return `the command must be one of: ${Object.keys(shapes).join(', ')}`;
  if (args.length !== shapes[command]) return `${command} takes ${shapes[command]} more argument(s)`;
  if ((command === 'allow' || command === 'invite') && !PHONE.test(args[0])) return 'the number must be +639 and 9 digits (a made-up one)';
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
