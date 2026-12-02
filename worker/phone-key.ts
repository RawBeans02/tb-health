// The phone key's type, on its own: codes.ts makes keys (phoneKey()) and imports env.ts, so the
// modules that only take one (guard.ts, retention.ts, db/erase.ts) import the type from here and
// make no import cycle through codes.ts. A type only: nothing here exists once the Worker is built.

/**
 * What the guards and codes key on instead of a phone number (3.3). Its own type, so a route
 * can't hand guard.ts the number itself (data-A10). Only phoneKey() in codes.ts makes one.
 */
export type PhoneKey = string & { readonly phoneKey: unique symbol };
