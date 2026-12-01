// Input checks (MY-CARE-PLAN 5.1): each field that fails gets a code, all at once, answered as
// 422 {"error": {"code": "validation", "fields": {…}}}. Nothing is changed to make a value fit
// (3.1: no silent changes); a line of text loses only the spaces at its ends. Lengths count
// characters as SQLite's length() does, so a value that passes here never trips a CHECK.
import { readCode } from './crypto.ts';
import { HttpError } from './http.ts';
import { isRealDate } from './time.ts';

/** Philippine mobile numbers only, in E.164 (T19). */
export const PHONE = /^\+639\d{9}$/;
/** A place id from the site's data (data/place-ids.json). */
const PLACE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
/** The same, but a line break (\n) is allowed: notes and questions span lines. */
const CONTROL_BUT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/;
/** A time of day, as the migrations' CHECK takes it (0004). */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/**
 * Five digits with only spaces, dots, dashes, slashes or brackets between them, in any script: an
 * ID, licence or phone number in a note, which 3.3 never stores, however it's written (review
 * TB-R20; decision MC15). A date in a note is written with its month in words.
 */
const NUMBER_RUN = /(?:\p{Nd}[\s.\-\/()]*){5}/u;

export const chars = (text: string): number => [...text].length;

export class Fields {
  // No prototype, so a "__proto__" field is refused as unknown like any other (data-A13).
  readonly errors: Record<string, string> = Object.create(null) as Record<string, string>;

  /** Fields not in `allowed` are refused: an unknown field is a client bug, not something to drop. */
  constructor(
    private readonly body: Readonly<Record<string, unknown>>,
    allowed: readonly string[],
  ) {
    for (const key of Object.keys(body)) if (!allowed.includes(key)) this.errors[key] = 'unknown';
  }

  has(name: string): boolean {
    return Object.hasOwn(this.body, name) && this.body[name] !== undefined;
  }

  private value(name: string, optional: boolean): unknown {
    const value = this.body[name];
    if ((value === undefined || value === null) && !optional) this.errors[name] = 'required';
    return value ?? undefined;
  }

  /** One line of text, 1 to `max` characters once its end spaces go, with no control characters. */
  line(name: string, max: number, opts: { optional?: boolean; noNumbers?: boolean } = {}): string | undefined {
    const value = this.value(name, opts.optional ?? false);
    if (value === undefined) return undefined;
    if (typeof value !== 'string') return this.fail(name, 'invalid');
    const text = value.trim();
    if (text === '') return this.fail(name, 'required');
    if (chars(text) > max) return this.fail(name, 'too_long');
    if (CONTROL.test(text)) return this.fail(name, 'invalid');
    if (opts.noNumbers && NUMBER_RUN.test(text)) return this.fail(name, 'has_number');
    return text;
  }

  /** Text that may span lines (notes, questions), 1 to `max` characters once its end spaces go. */
  text(name: string, max: number, opts: { optional?: boolean } = {}): string | undefined {
    const value = this.value(name, opts.optional ?? false);
    if (value === undefined) return undefined;
    if (typeof value !== 'string') return this.fail(name, 'invalid');
    const text = value.trim();
    if (text === '') return opts.optional ? undefined : this.fail(name, 'required');
    if (chars(text) > max) return this.fail(name, 'too_long');
    if (CONTROL_BUT_NEWLINE.test(text)) return this.fail(name, 'invalid');
    return text;
  }

  /** A real calendar date, YYYY-MM-DD. */
  date(name: string, opts: { optional?: boolean } = {}): string | undefined {
    const value = this.value(name, opts.optional ?? false);
    if (value === undefined) return undefined;
    return isRealDate(value) ? value : this.fail(name, 'invalid');
  }

  /** A time of day, HH:MM, 00:00 to 23:59. */
  time(name: string): string | undefined {
    const value = this.value(name, false);
    if (value === undefined) return undefined;
    return typeof value === 'string' && TIME.test(value) ? value : this.fail(name, 'invalid');
  }

  /** A whole number from min to max. */
  int(name: string, min: number, max: number, opts: { optional?: boolean } = {}): number | undefined {
    const value = this.value(name, opts.optional ?? false);
    if (value === undefined) return undefined;
    if (typeof value !== 'number' || !Number.isInteger(value)) return this.fail(name, 'invalid');
    return value < min || value > max ? this.fail(name, 'out_of_range') : value;
  }

  /**
   * A number with one decimal at most, from min to max, as tenths (54.1 is 541). More decimals
   * are refused, never rounded: no silent changes (3.1).
   */
  tenths(name: string, min: number, max: number): number | undefined {
    const value = this.value(name, false);
    if (value === undefined) return undefined;
    if (typeof value !== 'number' || !Number.isFinite(value) || !/^\d+(\.\d)?$/.test(String(value))) return this.fail(name, 'invalid');
    return value < min || value > max ? this.fail(name, 'out_of_range') : Math.round(value * 10);
  }

  bool(name: string): boolean | undefined {
    const value = this.value(name, false);
    if (value === undefined) return undefined;
    return typeof value === 'boolean' ? value : this.fail(name, 'invalid');
  }

  /** A list of distinct codes from `values`, min to max of them. */
  codes<T extends string>(name: string, values: readonly T[], min: number, max: number): T[] | undefined {
    const value = this.value(name, false);
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || !value.every((item) => typeof item === 'string' && (values as readonly string[]).includes(item))) return this.fail(name, 'invalid');
    if (new Set(value).size !== value.length) return this.fail(name, 'invalid');
    return value.length < min || value.length > max ? this.fail(name, 'out_of_range') : (value as T[]);
  }

  oneOf<T extends string>(name: string, values: readonly T[], opts: { optional?: boolean } = {}): T | undefined {
    const value = this.value(name, opts.optional ?? false);
    if (value === undefined) return undefined;
    return typeof value === 'string' && (values as readonly string[]).includes(value) ? (value as T) : this.fail(name, 'invalid');
  }

  phone(name: string): string | undefined {
    const value = this.value(name, false);
    if (value === undefined) return undefined;
    return typeof value === 'string' && PHONE.test(value) ? value : this.fail(name, 'invalid');
  }

  placeId(name: string, opts: { optional?: boolean } = {}): string | undefined {
    const value = this.value(name, opts.optional ?? false);
    if (value === undefined) return undefined;
    return typeof value === 'string' && value.length <= 160 && PLACE_ID.test(value) ? value : this.fail(name, 'invalid');
  }

  /** A sharing code, typed or scanned, as readCode takes it (T7): its 8 characters, or `invalid`. */
  code(name: string): string | undefined {
    const value = this.value(name, false);
    if (value === undefined) return undefined;
    return readCode(value) ?? this.fail(name, 'invalid');
  }

  /** Throws the 422 if any field failed. */
  done(): void {
    if (Object.keys(this.errors).length > 0) throw new HttpError(422, 'validation', this.errors);
  }

  private fail(name: string, code: string): undefined {
    this.errors[name] = code;
    return undefined;
  }
}
