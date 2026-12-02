// The account page's island (design/v8/Account.dc.html; MY-CARE-PLAN 6.1; the plan's C7 and C11):
// sign up in five steps, log in, the signed-in panel, log out and log out everywhere (MC17). One
// language's strings: the page has no in-place switch, so typed values aren't carried across
// languages (B14).
//
// Nothing is stored on the device: the session is the API's HttpOnly cookie, and what was typed
// lives in this component only. No number, PIN or code goes in a URL (T7). The design opens on
// sign-up; /care/account#login opens on log-in, for My care's "Log in" link.
import { useEffect, useRef, useState } from 'preact/hooks';
import { FormSheet } from './FormSheet.tsx';
import { useIdle } from './idle.ts';
import type { account } from '../../content/account.ts';
import { fill } from '../../content/types.ts';
import { api, type ApiAnswer } from '../../lib/care/api.ts';
import { INACTIVE_MONTHS, LIMITS } from '../../lib/care/limits.ts';
import { lockedMinutes, loginError, unavailable, type LoginErrorKey } from '../../lib/care/login.ts';
import { isSixDigits, sixDigits, toE164 } from '../../lib/care/phone.ts';
import { NOTICE_VERSION, signupError, type SignupErrorKey, type SignupField, type Step } from '../../lib/care/signup.ts';
import type { Lang } from '../../lib/i18n.ts';

type AccountText = { [K in keyof typeof account]: string };
type Field = 'phone' | 'pin' | 'code' | SignupField;
type ErrorKey = LoginErrorKey | SignupErrorKey | 'eLogout';

/** `me` as the API gives it (worker/routes/me.ts), the parts this page reads. */
interface Me {
  role: 'patient' | 'worker' | 'admin';
  display_name: string;
  wrong_pin_tries?: number;
  /** A health worker's status (DB17): only a verified, active one has My patients. */
  verified?: boolean;
  suspended?: boolean;
}

/** A health worker who can open My patients: verified, and not suspended (T5). */
const activeWorker = (me: Me): boolean => me.role === 'worker' && me.verified === true && me.suspended !== true;

const isMe = (data: unknown): data is Me =>
  !!data && typeof data === 'object' && ['patient', 'worker', 'admin'].includes((data as Me).role) && typeof (data as Me).display_name === 'string';

interface Props {
  lang: Lang;
  t: AccountText;
  /** My care's emergency line (MyCare.dc.html safety; B18). */
  safety: string;
  /** My care's page in this language. */
  careHref: string;
  /** My patients, a health worker's page, in this language (phase D). */
  patientsHref: string;
  /** About's privacy section in this language (Account.dc.html:110). */
  privacyHref: string;
  /** My care's Cancel, for the delete sheet (phase E; MyCare.dc.html). */
  cancel: string;
}

const STEPS = [1, 2, 3, 4, 5] as const;

/** The signed-in panel's sheets, each asking for the PIN again. */
type SheetKind = 'download' | 'delete' | 'logoutAll';


export default function Account({ lang, t, safety, careHref, patientsHref, privacyHref, cancel }: Props) {
  // Checking the session first: the page shows nothing until the API answers.
  const [view, setView] = useState<'checking' | 'out' | 'in'>('checking');
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [step, setStep] = useState<Step>(1);
  const [me, setMe] = useState<Me | null>(null);
  const [tries, setTries] = useState(0);
  const [role, setRole] = useState<'patient' | 'worker'>('patient');
  const [name, setName] = useState('');
  const [invite, setInvite] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [code, setCode] = useState('');
  const [consent, setConsent] = useState(false);
  const [adult, setAdult] = useState(false);
  const [needCode, setNeedCode] = useState(false);
  // The number the last sign-up code went to, while that code is unspent: back at step 2 with the
  // same number, Next keeps it instead of asking for another (review, acc-signup-code-lost-1).
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<{ key: ErrorKey; text: string; n: number } | null>(null);
  // Each failed try gets a new alert, so the same error shown again is read out again (audit B3).
  const attempts = useRef(0);
  const [invalid, setInvalid] = useState<readonly Field[]>([]);
  const [busy, setBusy] = useState(false);
  // The sheets that ask for the PIN again: download and delete (phase E; MC9, MC14) and log out
  // everywhere (MC17). And the line shown once the account is gone.
  const [sheet, setSheet] = useState<{ key: number; kind: SheetKind; closing: boolean } | null>(null);
  // The PIN typed in the open sheet: the download asks for it again, as the deletion does (review TB-R17).
  const [sheetPin, setSheetPin] = useState('');
  const [sheetError, setSheetError] = useState<{ text: string; n: number }>({ text: '', n: 0 });
  const [deleted, setDeleted] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  /** The open sheet's key: an answer that comes after its sheet closed is dropped. */
  const openSheet = useRef<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const roles = useRef<HTMLUListElement>(null);
  // Set before a change the person caused, so focus follows to the new heading.
  const moveFocus = useRef(false);
  // Moves on with each sign-in and sign-out (Log out, a 401, the idle limit): a GET /me that was on
  // its way then is dropped, so it can't bring the signed-in panel back (review TB-R18).
  const session = useRef(0);
  // Past the role's idle limit with no answer from the API, the signed-in panel goes as on a 401,
  // asking the server nothing (T12; review TB-R18).
  const idle = useIdle(signedOut);

  /** Forget everything typed, a sheet's PIN too: after a log-out, or when a re-check finds no session (T12; review priv-1). */
  function reset() {
    setRole('patient');
    setName('');
    setInvite('');
    setPhone('');
    setPin('');
    setCode('');
    setConsent(false);
    setAdult(false);
    setNeedCode(false);
    setCodeSentTo(null);
    setNote('');
    setStep(1);
    setError(null);
    setInvalid([]);
    setSheetPin('');
  }

  async function check() {
    const mine = session.current;
    const answer = await api<Me>('GET', '/me');
    if (mine !== session.current) return;
    if (answer.ok && isMe(answer.data)) {
      idle.signedIn(answer.data.role);
      setMe(answer.data);
      setView('in');
      return;
    }
    // Signed out: nothing typed before stays, even after the browser restores the page from memory,
    // and no sheet stays open to come back after the next log-in (T12).
    idle.signedOut();
    closeSheetNow();
    reset();
    setMe(null);
    setView('out');
    // No session is the usual answer; anything else means signing in won't work either.
    if (!answer.ok && answer.status !== 401) fail(unavailable(answer.status));
  }

  useEffect(() => {
    if (location.hash === '#login') setMode('login');
    void check();
    // Back to a page the browser kept in memory, after a log-out elsewhere: ask again (P:846).
    // Past the idle limit, the page signs out first, and asks nothing (review TB-R18).
    const onShow = (event: PageTransitionEvent) => {
      if (!idle.check() && event.persisted) void check();
    };
    addEventListener('pageshow', onShow);
    return () => removeEventListener('pageshow', onShow);
  }, []);

  // Each new screen: focus on its heading, read out, and the page from the top (Account.dc.html:180-183).
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: 'instant' });
  }, [view, mode, step]);

  // The error line in view, clear of the pinned Next (review a11y-1), as the sheet's is. After the
  // effect above, so a refusal that goes back a step still shows its line.
  const alertLine = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) alertLine.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [error?.n]);

  function fail(key: ErrorKey, fields: readonly Field[] = [], retryAfter?: number) {
    attempts.current += 1;
    setError({ key, text: errorText(key, retryAfter), n: attempts.current });
    setInvalid(fields);
  }

  /** An error's words: W20 with its minutes (its own English for 1), W27 with the name's limit. */
  function errorText(key: ErrorKey, retryAfter?: number): string {
    if (key === 'eLocked') {
      const minutes = lockedMinutes(retryAfter);
      return fill(minutes === 1 ? t.eLocked1 : t.eLocked, { minutes: String(minutes) });
    }
    if (key === 'eNameInvalid') return fill(t.eNameInvalid, { max: String(LIMITS.signup.display_name) });
    return t[key];
  }

  function clearError() {
    setError(null);
    setInvalid([]);
    setNote('');
  }

  function go(next: Step) {
    clearError();
    moveFocus.current = true;
    setStep(next);
  }

  function switchMode(next: 'signup' | 'login') {
    if (next === mode) return;
    clearError();
    setDeleted(false);
    setMode(next);
    if (next === 'signup') setStep(1);
  }

  /** A texted code: for sign-up at step 2 and on resend, or for a log-in after the third lockout (T24). */
  async function sendCode(e164: string, purpose: 'signup' | 'login', again: boolean): Promise<boolean> {
    setNote('');
    const answer = await api('POST', '/auth/code', { phone: e164, purpose });
    if (!answer.ok) {
      if (answer.status === 422) fail('ePhone', ['phone']);
      else fail(unavailable(answer.status));
      return false;
    }
    if (again) setNote(t.resent);
    return true;
  }

  /**
   * Signed in: a patient goes to My care, and a verified, active health worker to My patients
   * (Account.dc.html:187), unless T24's notice has wrong tries to show first.
   */
  function signedIn(who: Me) {
    const wrong = who.wrong_pin_tries ?? 0;
    setPin('');
    setCode('');
    setNeedCode(false);
    setNote('');
    const home = who.role === 'patient' ? careHref : activeWorker(who) ? patientsHref : null;
    if (home && wrong === 0) {
      // Nothing typed stays on a page the browser may keep in memory (T12).
      reset();
      location.assign(home);
      return;
    }
    // This answer started the session: its absolute limit counts from now too.
    session.current += 1;
    idle.signedIn(who.role, Date.now());
    setMe(who);
    setTries(wrong);
    moveFocus.current = true;
    setView('in');
  }

  async function logIn() {
    const e164 = toE164(phone);
    if (!e164) return fail('ePhone', ['phone']);
    if (!isSixDigits(pin)) return fail('ePin', ['pin']);
    if (needCode && !isSixDigits(code)) return fail('eOtp', ['code']);
    clearError();
    setBusy(true);
    const answer = await api<Me>('POST', '/auth/login', { phone: e164, pin, ...(needCode ? { code } : {}) });
    setBusy(false);
    if (answer.ok && isMe(answer.data)) return signedIn(answer.data);
    if (answer.ok) return fail('eUnavailable');
    const { key, fields } = loginError(answer.status, answer.error);
    if (key === 'eCodeNeeded' && !needCode) {
      setNeedCode(true);
      void sendCode(e164, 'login', false);
    } else if (needCode && key === 'eLogin') {
      // A log-in code works once, even when the PIN was wrong: a new one goes out, and the page
      // says so with resent (review acc-login-code-1).
      setCode('');
      void sendCode(e164, 'login', true);
    }
    fail(key, fields, answer.retryAfter);
  }

  /** Next on steps 1 to 4, Create account on step 5 (Account.dc.html:189-206). */
  async function signUp() {
    if (step === 1) {
      if (!name.trim()) return fail('eName', ['name']);
      if (role === 'worker' && !invite.trim()) return fail('eCode', ['invite']);
      return go(2);
    }
    const e164 = toE164(phone);
    if (step === 2) {
      if (!e164) return fail('ePhone', ['phone']);
      if (codeSentTo === e164) return go(3);
      setBusy(true);
      const sent = await sendCode(e164, 'signup', false);
      setBusy(false);
      if (sent) {
        setCode('');
        setCodeSentTo(e164);
        go(3);
      }
      return;
    }
    if (step === 3) return isSixDigits(code) ? go(4) : fail('eOtp', ['code']);
    if (step === 4) return isSixDigits(pin) ? go(5) : fail('ePin', ['pin']);
    if (!consent) return fail('eConsent', ['consent']);
    if (!adult) return fail('eAdult', ['adult']);
    if (!e164) return go(2);
    clearError();
    setBusy(true);
    const body = {
      phone: e164,
      code,
      role,
      display_name: name.trim(),
      ...(role === 'worker' ? { invite_code: invite.trim() } : {}),
      pin,
      consent: { notice_version: NOTICE_VERSION },
      adult: true,
      lang,
    };
    const answer = await api<Me>('POST', '/auth/signup', body);
    setBusy(false);
    if (answer.ok && isMe(answer.data)) return signedIn(answer.data);
    if (answer.ok) return fail('eUnavailable');
    // Back to the earliest step that owns a failing field, with everything typed kept (C11). Only a
    // 422 on the typed fields comes before the server checks the code (worker/routes/auth.ts
    // postSignup), so only then is the code kept. The invitation is the exception: its 422 can also
    // come after the check, when another sign-up used it first.
    if (answer.status !== 422 || !answer.error.fields || 'invite_code' in answer.error.fields) setCodeSentTo(null);
    const refused = signupError(answer.status, answer.error);
    if (refused.step !== null && refused.step !== step) {
      moveFocus.current = true;
      setStep(refused.step);
    }
    fail(refused.key, refused.fields);
  }

  async function onSubmit(event: Event) {
    event.preventDefault();
    if (busy) return;
    setDeleted(false);
    await (mode === 'login' ? logIn() : signUp());
  }

  async function logOut() {
    if (busy) return;
    clearError();
    setBusy(true);
    const answer = await api('POST', '/auth/logout');
    setBusy(false);
    // 401: the session had already ended. Either way, nothing of it stays on the page.
    if (answer.ok || answer.status === 401) {
      signedOut();
      return;
    }
    fail('eLogout');
  }

  /**
   * Nothing of the session stays on the page: the log-in form, with focus on its heading, and no
   * sheet. However it ends (Log out, even one answered after a sheet opened; a 401; the idle limit;
   * Log out everywhere; the deletion), an open sheet goes at once, so the next log-in opens none (T12).
   */
  function signedOut() {
    session.current += 1;
    idle.signedOut();
    closeSheetNow();
    reset();
    setMe(null);
    setTries(0);
    setMode('login');
    moveFocus.current = true;
    setView('out');
  }

  /**
   * POST /me/export (T15): the PIN again, as for a deletion (review TB-R17, MC14), then the JSON
   * file, saved as a download. From the download sheet, or from the delete sheet's own button with
   * the PIN typed in that sheet. Resolves whether the file was saved; a refusal shows in the sheet.
   */
  async function download(): Promise<boolean> {
    if (busy || sheet === null) return false;
    const key = sheet.key;
    if (!isSixDigits(sheetPin)) {
      sheetFail(t.ePin);
      return false;
    }
    setBusy(true);
    const answer = await api<Record<string, unknown>>('POST', '/me/export', { pin: sheetPin });
    setBusy(false);
    if (openSheet.current !== key) return false;
    if (!answer.ok) {
      sheetRefused(answer);
      return false;
    }
    const file = new Blob([JSON.stringify(answer.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    // The Manila date, as the Worker names the file (worker/routes/privacy.ts).
    link.href = url;
    link.download = `tb-ph-my-care-${new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    return true;
  }

  /** The download sheet's own button: once the file is saved, the sheet closes. */
  async function confirmDownload() {
    if (await download()) closeSheet();
  }

  function showSheet(kind: SheetKind) {
    clearError();
    setSheetPin('');
    setSheetError({ text: '', n: sheetError.n });
    const key = (sheet?.key ?? 0) + 1;
    openSheet.current = key;
    setSheet({ key, kind, closing: false });
  }

  /** Its PIN goes as it starts to slide out, as the log-in PIN goes on a log-out (T12). */
  function closeSheet() {
    openSheet.current = null;
    setSheetPin('');
    setSheet((open) => (open ? { ...open, closing: true } : open));
  }

  /** Signed out from under the sheet: it goes at once, with nothing to slide back to. */
  function closeSheetNow() {
    openSheet.current = null;
    setSheetPin('');
    setSheet(null);
  }

  function sheetFail(text: string) {
    setSheetError((last) => ({ text, n: last.n + 1 }));
  }

  /**
   * A sheet's PIN refused, or no answer: its line in the sheet. A wrong PIN is W70; a lock, a code
   * needed, offline and unavailable are MC1's lines. Any other 401 means the session has ended.
   */
  function sheetRefused(answer: Extract<ApiAnswer<unknown>, { ok: false }>) {
    if (answer.status === 401 && answer.error.code === 'invalid_pin') return sheetFail(t.ePinWrong);
    if (answer.status === 401 && answer.error.code === 'code_needed') return sheetFail(t.eCodeNeeded);
    if (answer.status === 401) {
      signedOut();
      return;
    }
    if (answer.status === 429) return sheetFail(errorText('eLocked', answer.retryAfter));
    if (answer.status === 422) return sheetFail(t.ePin);
    sheetFail(answer.status === 0 ? t.eOffline : t.eUnavailable);
  }

  /**
   * POST /auth/logout-all (MC17; review TB-R13): the PIN, then every session of the account ends,
   * this one too, and the page shows its own signed-out state, as Log out does.
   */
  async function confirmLogoutAll() {
    if (busy || sheet === null) return;
    const key = sheet.key;
    if (!isSixDigits(sheetPin)) {
      sheetFail(t.ePin);
      return;
    }
    setBusy(true);
    const answer = await api('POST', '/auth/logout-all', { pin: sheetPin });
    setBusy(false);
    if (openSheet.current !== key) return;
    if (answer.ok) {
      signedOut();
      return;
    }
    sheetRefused(answer);
  }

  /** POST /me/delete (T15): the PIN again, then the account goes, and the page says so (W71). */
  async function confirmDelete() {
    if (busy || sheet === null) return;
    const key = sheet.key;
    if (!isSixDigits(sheetPin)) {
      sheetFail(t.ePin);
      return;
    }
    setBusy(true);
    const answer = await api('POST', '/me/delete', { pin: sheetPin });
    setBusy(false);
    if (openSheet.current !== key) return;
    if (answer.ok) {
      setDeleted(true);
      signedOut();
      return;
    }
    sheetRefused(answer);
  }

  /** The role list is a radio group: one Tab stop, the arrow keys move and choose (review C6). */
  function onRoleKey(event: KeyboardEvent) {
    const arrow = event.key === 'ArrowDown' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowLeft';
    if (!arrow) return;
    event.preventDefault();
    const next = role === 'patient' ? 'worker' : 'patient';
    pickRole(next);
    roles.current?.querySelectorAll<HTMLButtonElement>('button')[next === 'patient' ? 0 : 1]?.focus();
  }

  function pickRole(next: 'patient' | 'worker') {
    setRole(next);
    clearError();
  }

  const alert = error ? (
    <p class="c-err" role="alert" data-error={error.key} key={error.n} ref={alertLine}>
      {error.text}
    </p>
  ) : null;
  const bad = (field: Field) => (invalid.includes(field) ? ('true' as const) : undefined);
  /** A PIN or code field keeps digits only, at most 6, and shows what it kept. */
  const digits = (set: (value: string) => void) => (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    const value = sixDigits(input.value);
    input.value = value;
    set(value);
  };
  /** The PIN field of a sheet that asks for it again: the design's own label and note (MC9). */
  const sheetPinField = (
    <label class="c-fieldset">
      <span class="c-label">{t.pin}</span>
      <input
        class="c-field c-field-code"
        type="password"
        inputMode="numeric"
        maxLength={6}
        autocomplete="current-password"
        value={sheetPin}
        onInput={digits(setSheetPin)}
      />
      <span class="c-muted">{t.pinLogin}</span>
    </label>
  );

  if (view === 'checking') return <div class="c-form" aria-busy="true" />;

  if (view === 'in' && me) {
    return (
      <>
      <div class="c-panel c-enter" ref={panel}>
        <h1 class="c-h1" ref={heading} tabindex={-1}>
          {t.signedH}
        </h1>
        <p class="c-lede c-wrap-any">{me.display_name ? fill(t.signedAs, { name: me.display_name }) : t.signedPlain}</p>
        {tries > 0 && (
          <p class="c-label" role="status" data-notice="wrongTries">
            {fill(tries === 1 ? t.wrongTries1 : t.wrongTries, { n: String(tries) })}
          </p>
        )}
        {/* My care is a patient's page, My patients a verified, active health worker's (Account.dc.html:215). */}
        {me.role === 'patient' && (
          <a class="c-btn" href={careHref}>
            {t.goCare}
          </a>
        )}
        {activeWorker(me) && (
          <a class="c-btn" href={patientsHref}>
            {t.goDoctor}
          </a>
        )}
        <p class="c-muted">{safety}</p>
        <button type="button" class="c-link" onClick={logOut} aria-disabled={busy ? 'true' : undefined}>
          {t.logout}
        </button>
        {/* Every session of the account, with the PIN (W74, MC17; review TB-R13). */}
        <button type="button" class="c-link" onClick={() => showSheet('logoutAll')}>
          {t.logoutAll}
        </button>
        {/* Phase E (MC9): the person's own data (T15). An admin downloads only: the delete sheet's
            words are a patient's and a health worker's. */}
        <section class="c-section" aria-labelledby="acc-data-h">
          <h2 class="c-h2" id="acc-data-h">
            {t.dataH}
          </h2>
          {me.role === 'patient' && <p class="c-muted">{fill(t.dataInactive, { months: String(INACTIVE_MONTHS) })}</p>}
          <button type="button" class="c-btn" onClick={() => showSheet('download')}>
            {t.dataDownload}
          </button>
          {me.role !== 'admin' && (
            <button type="button" class="c-link" onClick={() => showSheet('delete')}>
              {t.dataDelete}
            </button>
          )}
        </section>
        {alert}
      </div>
      {sheet && (
        <FormSheet
          key={sheet.key}
          title={{ download: t.dataDownload, delete: t.deleteH, logoutAll: t.logoutAllH }[sheet.kind]}
          cancelLabel={cancel}
          saveLabel={{ download: t.dataDownload, delete: t.dataDelete, logoutAll: t.logoutAll }[sheet.kind]}
          busy={busy}
          error={sheetError.text}
          errorKey={sheetError.n}
          closing={sheet.closing}
          onSave={{ download: confirmDownload, delete: confirmDelete, logoutAll: confirmLogoutAll }[sheet.kind]}
          onClose={closeSheet}
          onClosed={() => setSheet(null)}
          background={panel}
          fallbackFocus={heading}
        >
          {sheet.kind === 'logoutAll' ? (
            /* W76, then the PIN field (MC17). */
            <>
              <p class="c-body">{t.logoutAllAsk}</p>
              {sheetPinField}
            </>
          ) : sheet.kind === 'delete' ? (
            <>
              <p class="c-body">{me.role === 'patient' ? t.deletePatient : t.deleteWorker}</p>
              <p class="c-muted">{t.deleteFirst}</p>
              {/* W69's download takes the PIN typed in this sheet (review TB-R17). */}
              <button type="button" class="c-btn c-btn-sm" onClick={() => void download()} aria-disabled={busy ? 'true' : undefined}>
                {t.dataDownload}
              </button>
              {sheetPinField}
            </>
          ) : (
            /* The download sheet (MC14): W72, the PIN field, then W73 on the file left on the device. */
            <>
              <p class="c-body">{t.downloadAsk}</p>
              {sheetPinField}
              <p class="c-muted">{t.downloadNote}</p>
            </>
          )}
        </FormSheet>
      )}
      </>
    );
  }

  const signup = mode === 'signup';
  const h1 = signup ? t[`h1_${step}`] : t.h1Login;
  return (
    <div class="c-titles c-gap-22">
      {(!signup || step === 1) && (
        <div class="c-seg c-seg--2" role="group" aria-label={t.modeAria}>
          <button type="button" aria-pressed={signup ? 'true' : 'false'} onClick={() => switchMode('signup')}>
            {t.segNew}
          </button>
          <button type="button" aria-pressed={signup ? 'false' : 'true'} onClick={() => switchMode('login')}>
            {t.segLogin}
          </button>
        </div>
      )}
      {signup && step > 1 && (
        <button type="button" class="c-back" onClick={() => go((step - 1) as Step)}>
          <span aria-hidden="true">‹</span>
          {t.back}
        </button>
      )}
      {signup && (
        <div class="c-titles c-gap-8">
          <p class="c-eyebrow">{fill(t.stepOf, { n: String(step) })}</p>
          <div class="c-steps" aria-hidden="true">
            {STEPS.map((n) => (
              <i data-on={n <= step ? '1' : '0'} key={n} />
            ))}
          </div>
        </div>
      )}
      <form class="c-form" noValidate onSubmit={onSubmit} aria-busy={busy ? 'true' : undefined}>
        <h1 class="c-h1" ref={heading} tabindex={-1}>
          {h1}
        </h1>
        {deleted && (
          <p class="c-label" role="status" data-notice="deleted">
            {t.deleted}
          </p>
        )}

        {signup && step === 1 && (
          <div class="c-form c-enter" key="s1">
            <ul ref={roles} class="c-list" role="radiogroup" aria-label={h1}>
              {(
                [
                  ['patient', t.rPatient, t.rPatientNote],
                  ['worker', t.rDoctor, t.rDoctorNote],
                ] as const
              ).map(([key, label, roleNote]) => (
                <li role="none" key={key}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={role === key ? 'true' : 'false'}
                    tabindex={role === key ? 0 : -1}
                    class="c-row c-opt"
                    onClick={() => pickRole(key)}
                    onKeyDown={onRoleKey}
                  >
                    <span class="c-role">
                      <span class="c-opt-label">{label}</span>
                      <span class="c-muted">{roleNote}</span>
                    </span>
                    <span aria-hidden="true" class="c-tick">
                      {role === key ? '✓' : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <label class="c-fieldset">
              <span class="c-label">{t.name}</span>
              <input class="c-field" type="text" autocomplete="nickname" value={name} aria-invalid={bad('name')} onInput={(event) => setName(event.currentTarget.value)} />
            </label>
            {role === 'worker' && (
              <label class="c-fieldset c-enter">
                <span class="c-label">{t.invite}</span>
                <input class="c-field" type="text" autocomplete="off" value={invite} aria-invalid={bad('invite')} onInput={(event) => setInvite(event.currentTarget.value)} />
              </label>
            )}
          </div>
        )}

        {signup && step === 2 && (
          <div class="c-titles c-gap-8 c-enter" key="s2">
            <label for="acc-phone" class="c-label">
              {t.phone}
            </label>
            <input
              id="acc-phone"
              class="c-field"
              type="tel"
              inputMode="numeric"
              autocomplete="tel"
              placeholder={t.phonePlaceholder}
              aria-describedby="acc-phone-n"
              value={phone}
              aria-invalid={bad('phone')}
              onInput={(event) => setPhone(event.currentTarget.value)}
            />
            <p id="acc-phone-n" class="c-muted">
              {t.phoneNote}
            </p>
          </div>
        )}

        {signup && step === 3 && (
          <div class="c-titles c-gap-10 c-enter" key="s3">
            <label for="acc-otp" class="c-label">
              {t.otp}
            </label>
            <input
              id="acc-otp"
              class="c-field c-field-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              autocomplete="one-time-code"
              aria-describedby="acc-otp-n"
              value={code}
              aria-invalid={bad('code')}
              onInput={digits(setCode)}
            />
            {/* The design's "any 6 digits" is false in the alpha (T18). The test-code hint (W17, MC5) comes
                in the alpha only: a release build passes it empty (Account.astro). */}
            <p id="acc-otp-n" class="c-muted">
              {[fill(t.sent, { p: phone.trim() }), t.testCode].filter(Boolean).join(' ')}
            </p>
            <div class="c-actions">
              <button
                type="button"
                class="c-link"
                onClick={async () => {
                  const e164 = toE164(phone);
                  if (!e164) return go(2);
                  if (busy) return;
                  setCode('');
                  setBusy(true);
                  if (await sendCode(e164, 'signup', true)) setCodeSentTo(e164);
                  setBusy(false);
                }}
              >
                {t.resend}
              </button>
              <span role="status" class="c-muted">
                {note}
              </span>
            </div>
          </div>
        )}

        {signup && step === 4 && (
          <div class="c-titles c-gap-8 c-enter" key="s4">
            <label for="acc-pin" class="c-label">
              {t.pin}
            </label>
            <input
              id="acc-pin"
              class="c-field c-field-code"
              type="password"
              inputMode="numeric"
              maxLength={6}
              autocomplete="new-password"
              aria-describedby="acc-pin-n"
              value={pin}
              aria-invalid={bad('pin')}
              onInput={digits(setPin)}
            />
            <p id="acc-pin-n" class="c-muted">
              {t.pinNew}
            </p>
          </div>
        )}

        {signup && step === 5 && (
          <div class="c-titles c-gap-10 c-enter" key="s5">
            <div class="c-card c-card--tight">
              <button type="button" role="checkbox" aria-checked={consent ? 'true' : 'false'} aria-invalid={bad('consent')} class="c-opt c-consent" onClick={() => (setConsent(!consent), clearError())}>
                <span class="c-consent-text">
                  {/* The test version's marker: the consent wording is a draft until the DPO's (W34, MC6). */}
                  {t.consentDraft && <span class="c-draft">{t.consentDraft}</span>}
                  {t.consent}
                </span>
                <span class="c-mark c-mark--sm" data-on={consent ? '1' : '0'} aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
              </button>
            </div>
            {/* In the alpha the privacy link opens the test version's note in place (MC7), so the public
                About page doesn't change; a release build links to About's privacy section, as designed. */}
            {t.privacyNote ? (
              <details class="c-privacy-note">
                <summary class="c-privacy">{t.privacy}</summary>
                <p class="c-muted">{t.privacyNote}</p>
              </details>
            ) : (
              <a class="c-privacy" href={privacyHref}>
                {t.privacy}
              </a>
            )}
            {/* The "18 or older" tick: the API needs adult: true (decision 6). Its words and place are
                the owner's (W16, MC4): after the consent tick, just above Create account. */}
            <div class="c-card c-card--tight">
              <button type="button" role="checkbox" aria-checked={adult ? 'true' : 'false'} aria-invalid={bad('adult')} class="c-opt c-consent" onClick={() => (setAdult(!adult), clearError())}>
                <span class="c-consent-text">{t.adult}</span>
                <span class="c-mark c-mark--sm" data-on={adult ? '1' : '0'} aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
              </button>
            </div>
          </div>
        )}

        {!signup && (
          <div class="c-form c-enter" key="login">
            <label class="c-fieldset">
              <span class="c-label">{t.phone}</span>
              <input
                class="c-field"
                type="tel"
                inputMode="numeric"
                autocomplete="tel"
                placeholder={t.phonePlaceholder}
                value={phone}
                aria-invalid={bad('phone')}
                onInput={(event) => {
                  setPhone(event.currentTarget.value);
                  // A log-in code belongs to the number it was asked for (review acc-needcode-phone-1).
                  if (needCode) {
                    setNeedCode(false);
                    setCode('');
                    setNote('');
                  }
                }}
              />
            </label>
            <label class="c-fieldset">
              <span class="c-label">{t.pin}</span>
              <input
                class="c-field c-field-code"
                type="password"
                inputMode="numeric"
                maxLength={6}
                autocomplete="current-password"
                value={pin}
                aria-invalid={bad('pin')}
                onInput={digits(setPin)}
              />
              <span class="c-muted">{t.pinLogin}</span>
            </label>
            {needCode && (
              <>
                <label class="c-fieldset">
                  <span class="c-label">{t.otp}</span>
                  <input
                    class="c-field c-field-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autocomplete="one-time-code"
                    value={code}
                    aria-invalid={bad('code')}
                    onInput={digits(setCode)}
                  />
                </label>
                <button
                  type="button"
                  class="c-link c-start"
                  onClick={async () => {
                    const e164 = toE164(phone);
                    if (!e164) return fail('ePhone', ['phone']);
                    if (busy) return;
                    setBusy(true);
                    await sendCode(e164, 'login', true);
                    setBusy(false);
                  }}
                >
                  {t.resend}
                </button>
                <p class="c-muted" role="status">
                  {note}
                </p>
              </>
            )}
          </div>
        )}

        {alert}
        <div class="c-pin">
          <button type="submit" class="c-btn c-btn-block" aria-disabled={busy ? 'true' : undefined}>
            {!signup ? t.login : step === 5 ? t.create : t.next}
          </button>
        </div>
      </form>
    </div>
  );
}
