#!/usr/bin/env node
// Prints the SQL that makes My care's admin account, or makes it again (MY-CARE-PLAN 5.3,
// RUNBOOK 3.10). The first admin isn't made through sign-up. The owner runs this once, then
// runs the SQL with `wrangler d1 execute … --file=<that file>`, then at once sets the admin's
// PIN with a reset code at /care/account (RUNBOOK 3.10).
//
// The account has no PIN: the PIN's pepper never leaves the Worker (T2), so nothing here could
// hash one. Reset-by-code works for an admin only while it has no PIN (the lead, 23 Nov 2026).
// Running this again for the same number ends that admin's sessions and removes its PIN, so a
// new one can be set the same way.
// In the alpha and on this Mac the number is also put on the allow-list, so the test code
// works for it (T18). Made-up numbers only there.
//
//   node scripts/care-seed-admin.mjs --phone +639000000009 --name "Sample admin" --env alpha > seed.sql
import { randomBytes } from 'node:crypto';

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

// Only a number with no profile, or the admin's own, is touched (auth-2). For a patient's or a
// health worker's number, the first statement fails a CHECK, and the file stops: wrangler runs
// it as one batch, so nothing in it is applied.
const notAdmin = `EXISTS (SELECT 1 FROM profiles p JOIN "user" u ON u.id = p.user_id WHERE u.phoneNumber = ${p} AND p.role <> 'admin')`;
const onlyAdmin = `AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = ${user} AND p.role <> 'admin')`;

const sql = [
  `-- My care admin seed, ${iso}, for ${env}. Next: set the PIN at once with a reset code (RUNBOOK 3.10).`,
  `-- Refused for a patient's or a health worker's number: this insert then fails profiles' role CHECK.`,
  `INSERT INTO profiles (user_id, role, display_name, created_at, updated_at) SELECT 'refused', 'not an admin: this number is a patient or health worker', 'refused', 0, 0 WHERE ${notAdmin};`,
  // The library's user row, in the formats it writes itself: a placeholder name and email (3.2).
  `INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (${quote(userId)}, 'account', ${quote(email)}, 0, NULL, ${quote(iso)}, ${quote(iso)}, ${p}, 1) ON CONFLICT (phoneNumber) DO NOTHING;`,
  // Seeding again ends the admin's sessions and removes its PIN (the lead, 23 Nov 2026).
  `DELETE FROM session WHERE userId = ${user} ${onlyAdmin};`,
  `DELETE FROM account WHERE userId = ${user} AND providerId = 'credential' ${onlyAdmin};`,
  `INSERT INTO profiles (user_id, role, display_name, lang, adult_confirmed_at, created_at, updated_at) SELECT id, 'admin', ${quote(name)}, 'en', ${now}, ${now}, ${now} FROM "user" WHERE phoneNumber = ${p} ON CONFLICT (user_id) DO UPDATE SET role = 'admin', display_name = excluded.display_name, updated_at = excluded.updated_at WHERE profiles.role = 'admin';`,
  ...(env === 'production' ? [] : [`INSERT INTO signup_allowlist (phone_e164, label, added_at) VALUES (${p}, 'admin', ${now}) ON CONFLICT (phone_e164) DO NOTHING;`]),
  '',
].join('\n');
process.stdout.write(sql);
