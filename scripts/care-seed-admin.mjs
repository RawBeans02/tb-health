#!/usr/bin/env node
// Prints the SQL that makes My care's admin account, or makes it again (MY-CARE-PLAN 5.3,
// RUNBOOK 3.12). The first admin isn't made through sign-up. The owner runs this, runs the SQL
// with `wrangler d1 execute … --file=<that file>`, then at once sets the admin's PIN with
// `care-admin.mjs <site> <admin number> first-pin`.
//
// The account has no PIN: the PIN's pepper never leaves the Worker (T2), so nothing here could
// hash one. Instead this prints a one-time setup secret, to the terminal only (stderr), and puts
// only its SHA-256 in the SQL: a library verification row named after the number, for an hour.
// `first-pin` sends it to POST /auth/admin-setup. An admin's PIN is never set by a code (review
// TB-R3): the alpha's test code is shared, and anyone can ask for codes to an admin's number.
// Running this again for the same number ends that admin's sessions, removes its PIN and makes a
// new secret, so a lost PIN is replaced the same way.
// In the alpha and on this Mac the number is also put on the allow-list, so the test code
// works for its log-in code after a lockout (T18, T24). Made-up numbers only there.
//
//   node scripts/care-seed-admin.mjs --phone +639000000009 --name "Sample admin" --env alpha > seed.sql
import { createHash, randomBytes } from 'node:crypto';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 1 ? process.argv[i + 1] : undefined;
};
const fail = (message) => {
  console.error(`care-seed-admin: ${message}`);
  process.exit(2);
};

const phone = arg('phone') ?? '';
const name = (arg('name') ?? '').trim();
const env = arg('env') ?? '';
if (!/^\+639\d{9}$/.test(phone)) fail('--phone must be a Philippine mobile number, +639 and 9 digits (T19).');
const control = [...name].some((char) => {
  const code = char.codePointAt(0) ?? 0;
  return code <= 0x1f || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
});
if (name.length < 1 || [...name].length > 60 || control) fail('--name must be 1 to 60 characters, with no control characters.');
if (!['local', 'alpha', 'production'].includes(env)) fail('--env must be local, alpha or production.');

/** Random text from an alphabet, as the library's own ids are: 32 letters and digits. */
const random = (length, alphabet) => {
  let text = '';
  while (text.length < length) for (const byte of randomBytes(64)) if (byte < 248 - (248 % alphabet.length) && text.length < length) text += alphabet[byte % alphabet.length];
  return text;
};
const quote = (text) => `'${text.replace(/'/g, "''")}'`;

const now = Date.now();
const iso = new Date(now).toISOString();
const userId = random(32, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789');
const email = `${random(24, 'abcdefghijklmnopqrstuvwxyz0123456789')}@users.invalid`;
const p = quote(phone);
const user = `(SELECT id FROM "user" WHERE phoneNumber = ${p})`;

// The one-time setup secret (review TB-R3): 32 characters from the Worker's code alphabet
// (worker/crypto.ts, SETUP_LENGTH), about 157 bits, shown in fours. Only its SHA-256 is stored.
const SETUP_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const secret = random(32, SETUP_ALPHABET);
const setup = `admin-setup-${phone}`;
const setupHash = createHash('sha256').update(secret).digest('hex');
const setupEnds = new Date(now + 60 * 60 * 1000).toISOString();

// Only a number with no profile, or the admin's own, is touched (auth-2). For a patient's or a
// health worker's number, the first statement fails a CHECK, and the file stops: wrangler runs
// it as one batch, so nothing in it is applied.
const notAdmin = `EXISTS (SELECT 1 FROM profiles p JOIN "user" u ON u.id = p.user_id WHERE u.phoneNumber = ${p} AND p.role <> 'admin')`;
const onlyAdmin = `AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = ${user} AND p.role <> 'admin')`;

const sql = [
  `-- My care admin seed, ${iso}, for ${env}. Next: set the PIN at once with care-admin.mjs first-pin and the setup secret this printed (RUNBOOK 3.12).`,
  `-- Refused for a patient's or a health worker's number: this insert then fails profiles' role CHECK.`,
  `INSERT INTO profiles (user_id, role, display_name, created_at, updated_at) SELECT 'refused', 'not an admin: this number is a patient or health worker', 'refused', 0, 0 WHERE ${notAdmin};`,
  // The library's user row, in the formats it writes itself: a placeholder name and email (3.2).
  `INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (${quote(userId)}, 'account', ${quote(email)}, 0, NULL, ${quote(iso)}, ${quote(iso)}, ${p}, 1) ON CONFLICT (phoneNumber) DO NOTHING;`,
  // Seeding again ends the admin's sessions and removes its PIN (the lead, 23 Nov 2026).
  `DELETE FROM session WHERE userId = ${user} ${onlyAdmin};`,
  `DELETE FROM account WHERE userId = ${user} AND providerId = 'credential' ${onlyAdmin};`,
  `INSERT INTO profiles (user_id, role, display_name, lang, adult_confirmed_at, created_at, updated_at) SELECT id, 'admin', ${quote(name)}, 'en', ${now}, ${now}, ${now} FROM "user" WHERE phoneNumber = ${p} ON CONFLICT (user_id) DO UPDATE SET role = 'admin', display_name = excluded.display_name, updated_at = excluded.updated_at WHERE profiles.role = 'admin';`,
  // The setup secret's hash, in place of any earlier one, for an hour (review TB-R3).
  `DELETE FROM "verification" WHERE "identifier" = ${quote(setup)};`,
  `INSERT INTO "verification" ("id", "identifier", "value", "expiresAt", "createdAt", "updatedAt") SELECT ${quote(random(32, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'))}, ${quote(setup)}, ${quote(setupHash)}, ${quote(setupEnds)}, ${quote(iso)}, ${quote(iso)} WHERE EXISTS (SELECT 1 FROM profiles WHERE user_id = ${user} AND role = 'admin');`,
  ...(env === 'production' ? [] : [`INSERT INTO signup_allowlist (phone_e164, label, added_at) VALUES (${p}, 'admin', ${now}) ON CONFLICT (phone_e164) DO NOTHING;`]),
  '',
].join('\n');
process.stdout.write(sql);
// To the terminal only, never into the SQL file. care-admin.mjs first-pin asks for it.
process.stderr.write(`care-seed-admin: the admin's one-time setup secret, for care-admin.mjs first-pin within the hour. Type it there; never save or send it:\n  setup secret: ${secret.match(/.{4}/g).join('-')}\n`);
