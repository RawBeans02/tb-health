// My care's island (design/v8/MyCare.dc.html; MY-CARE-PLAN 6.1; the plan's C8 and C9). The record
// is the server's: GET /care on load, and again after every change, so what shows is what the
// server worked out (due, taken, missed, progress). One language's strings (B14).
//
// States (MC:42-75): loading, failed (errText with no answer, W30's line for a failure; Try
// again; the emergency line, MC37), signed out, a health worker (docLede, with goDoctor to My
// patients), and the patient's record, where the emergency line also shows in How I feel and
// Questions (MC37). A signed-in account that can't open My care (an admin, no consent, an unverified or
// suspended worker) gets W4 (wrongRole).
//
// Sharing (phase D): the record's card lists who can see it, with Stop sharing, and the code
// sheet checks a health worker's code before sharing (DQ2: their name and facility, then Share).
//
// Nothing is stored on the device, and no style attribute is ever rendered: the bar's width and
// the weight bars' heights are set through CSSOM after the record loads (parts.tsx; docs/PLAN.md:40).
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { careChecked, careDow, careFeel, careKind, careStage, careWhy, myCare } from '../../content/mycare.ts';
import { fill } from '../../content/types.ts';
import { api, type ApiAnswer } from '../../lib/care/api.ts';
import { LIMITS } from '../../lib/care/limits.ts';
import { facilityName } from '../../lib/care/facility.ts';
import { CODE_LIFE_MS } from '../../lib/care/code.ts';
import { qrMatrix, qrPath, qrViewBox } from '../../lib/care/qr.ts';
import { lockedMinutes } from '../../lib/care/login.ts';
import { addMonths, fmtDate, fmtDayOfMonth, fmtInstantTime, fmtLong, fmtMonth, fmtMonthShort, fmtTime, manilaDate, monthCells, monthCounts, stripSteps, weightBars, weightChange, type DayState } from '../../lib/care/format.ts';
import { href, type Lang } from '../../lib/i18n.ts';
import { Field, FormSheet, PickList } from './FormSheet.tsx';
import { useIdle } from './idle.ts';
import { Bar, Spark } from './parts.tsx';

type Text<D> = { [K in keyof D]: string };
type Stage = keyof typeof careStage;
type Feeling = keyof typeof careFeel;
type Reason = keyof typeof careWhy;
type Checked = keyof typeof careChecked;
type Kind = keyof typeof careKind;

interface Dose {
  time_id: string;
  medicine_id: string;
  name: string;
  amount: string | null;
  note: string | null;
  time: string;
  taken_at: string | null;
}

/** GET /care (worker/routes/care.ts getCare), the parts this island reads. */
export interface CareRecord {
  today: string;
  stage: Stage | null;
  treatment_start_on: string | null;
  progress: { day: number; total: number; pct: number } | null;
  doses: Dose[];
  next_visit: { on: string; place: string | null; place_id: string | null } | null;
  feeling_today: { items: Feeling[]; note: string | null; flagged: boolean } | null;
  feeling_last: { feel_on: string; items: Feeling[]; note: string | null } | null;
  missed_without_reason: { missed_on: string } | null;
  weights: { weighed_on: string; kg: number }[];
  weight_first: { weighed_on: string; kg: number } | null;
  questions: { id: string; text: string; asked_at: string; answer: string | null; answered_by_name: string | null; answered_at: string | null }[];
  household: { total: number; under_5: number; checked: Checked } | null;
  /** Live shares, newest first (phase D; worker/routes/care.ts). */
  shares: { id: string; display_name: string; facility_id: string | null; since: string }[];
}

/** GET /care/records: the first page of one kind, newest first (B20: no "Show more" yet, W11). */
type RecordKind = 'visits' | 'results' | 'medicines';
/** Who added an entry (`author_role`, `entered_by_role`). */
type Role = 'patient' | 'worker';
type Visit = { id: string; seen_on: string; place: string | null; seen_by: string | null; notes: string; next_visit_on: string | null; author_role: Role };
type Result = { id: string; result_on: string; kind: Kind; text: string; author_role: Role };
type Entry = Visit | Result | { id: string; name: string; amount: string | null; note: string | null; ends_on: string | null; times: string[]; entered_by_role: Role };
type Question = CareRecord['questions'][number];

/**
 * What a Remove sheet takes back (MC20; plan 5.3's retract), by its API path's kind, with the
 * entry as its row showed it when the sheet opened: the sheet shows that, whatever reloads meanwhile.
 */
type Removal = { kind: 'consultations'; entry: Visit } | { kind: 'results'; entry: Result } | { kind: 'questions'; entry: Question };

interface Month {
  month: string;
  days: { date: string; state: DayState }[];
}

/** `failed` keeps the status the record failed with: 0, no answer at all (B3). */
type View = { kind: 'loading' } | { kind: 'failed'; status: number } | { kind: 'out' } | { kind: 'worker' } | { kind: 'other' } | { kind: 'patient'; record: CareRecord };

/** The sheets (MC:247-290), one at a time, and the confirmation before a Remove (MC20). */
type SheetKind = 'medicine' | 'stage' | 'consultation' | 'result' | 'feel' | 'why' | 'weight' | 'question' | 'household' | 'code' | 'qr' | 'remove';

/** My QR code's sheet (D11): the one-time code and its drawing, while it loads, or failed (W52). */
type Qr = { state: 'loading' } | { state: 'shown'; code: string; path: string; viewBox: string } | { state: 'failed' };

/**
 * A new code this long before the old one expires, so the sheet never shows a dead one (DB8).
 * Counted from when each code arrives, not from its expires_at, so a phone's clock that is off
 * can neither ask every few seconds nor leave a dead code on screen. Never while the page is out
 * of view, since each one refreshes the session: it comes when the page is back (review TB-R18).
 */
const RENEW_AFTER_MS = CODE_LIFE_MS - 60_000;

interface Sheet {
  kind: SheetKind;
  /** A new one for each opening, so a sheet opened as the last one closes starts fresh (P:805). */
  key: number;
  closing: boolean;
}

export interface Props {
  lang: Lang;
  t: Text<typeof myCare>;
  stages: Text<typeof careStage>;
  kinds: Text<typeof careKind>;
  dow: Text<typeof careDow>;
  feel: Text<typeof careFeel>;
  why: Text<typeof careWhy>;
  checked: Text<typeof careChecked>;
  /** The account page's log-out failure (W29), which My care's Log out shares. */
  eLogout: string;
  /** The code sheet's refusals, the account page's lines (the lead's reuses): W48 is W23, W49 is W20. */
  eCodeInvalid: string;
  eLocked: string;
  eLocked1: string;
  /** W30's line for an answer that is a failure, the account page's, as My patients shows it (MC11). */
  eUnavailable: string;
  accountHref: string;
  /** My patients, a health worker's page (phase D): docLede's goDoctor (MyCare.dc.html:73). */
  patientsHref: string;
}

const STAGES = ['screening', 'testing', 'intensive', 'continuation', 'done'] as const satisfies readonly Stage[];
/** The stage sheet's choices: all but Treatment completed, which only a health worker records (MC26). */
const PATIENT_STAGES = STAGES.filter((stage) => stage !== 'done');
const FEELINGS = ['fine', 'nausea', 'appetite', 'joint', 'rash', 'tingling', 'dizzy', 'yellow', 'vision', 'other'] as const satisfies readonly Feeling[];
const REASONS = ['forgot', 'unwell', 'ranout', 'away', 'other'] as const satisfies readonly Reason[];
const KINDS = ['xpert', 'smear', 'xray', 'other'] as const satisfies readonly Kind[];
const CHECKED = ['all', 'some', 'none'] as const satisfies readonly Checked[];
const TABS = [
  ['visits', 'tabC', 'addC'],
  ['results', 'tabR', 'addR'],
  ['medicines', 'tabM', 'addM'],
] as const;

export default function MyCare({ lang, t, stages, kinds, dow, feel, why, checked, eLogout, eCodeInvalid, eLocked, eLocked1, eUnavailable, accountHref, patientsHref }: Props) {
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [month, setMonth] = useState<{ ym: string; data: Month | null; failed: boolean } | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [sheetError, setError] = useState({ text: '', n: 0 });
  /** The sheet's error line: each failed try gets a new key, so it is read out again. */
  const setSheetError = (text: string) => setError((e) => ({ text, n: text ? e.n + 1 : e.n }));
  const [busy, setBusy] = useState(false);
  const [markError, setMarkError] = useState('');
  const [recordsError, setRecordsError] = useState('');
  // W50: Stop sharing failed (network or server); the share stays as it was.
  const [shareError, setShareError] = useState(false);
  const [qr, setQr] = useState<Qr>({ state: 'loading' });
  const renew = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The open QR sheet's key, or null: a code that lands after the sheet closed arms nothing.
  const qrOpen = useRef<number | null>(null);
  // When the code on show arrived, or null while none is.
  const qrAt = useRef<number | null>(null);
  const [logoutError, setLogoutError] = useState(false);
  // The name for "Hello, {name}" (MC:79): the account's, from GET /me.
  const [name, setName] = useState('');
  const [tab, setTab] = useState<RecordKind>('visits');
  const [records, setRecords] = useState<{ kind: RecordKind; entries: Entry[] | null; failed: boolean } | null>(null);
  // The entry the Remove sheet is for, while it's open (MC20).
  const [removal, setRemoval] = useState<Removal | null>(null);
  // What's on show, for reloads that finish after a later change.
  const shown = useRef<{ ym: string | null; tab: RecordKind }>({ ym: null, tab: 'visits' });
  // Only the newest answer of each kind counts, and none from before a log-out, a 401 or a page the
  // browser restored from memory: `session` moves on with those, `asked` with each request (review
  // mycare-race-1, priv-3).
  const session = useRef(0);
  const asked = useRef({ record: 0, month: 0, records: 0 });
  /** A request's ticket: still current when its answer comes, or dropped. */
  const ticket = (kind: 'record' | 'month' | 'records') => {
    const mine = { session: session.current, n: ++asked.current[kind] };
    return () => mine.session === session.current && mine.n === asked.current[kind];
  };
  // Where focus goes once the record has redrawn: a dose's other control after Mark or Undo, the
  // records' Add (or Add a question) after Remove, or the page heading (review mycare-focus-mark, a11y-2, sheet-focus-fallback).
  const focusNext = useRef<string | null>(null);
  // Set with focusNext by an entry's Remove: only focus that was lost (with the row) moves, never
  // focus the person has moved on while the record reloaded.
  const onlyIfLost = useRef(false);
  // Where a medicine's Remove left focus when pressed: the Remove, or the page's main where a click
  // doesn't focus a button (Safari). Its row goes only when the records reload, after the record
  // has redrawn, so focus still there hasn't been moved on, and counts as lost.
  const pressed = useRef<Element | null>(null);
  // The code sheet's step 2 question, which takes focus when it appears.
  const ask = useRef<HTMLParagraphElement>(null);
  // Set by the person's own action (Log out, a 401 after one), so a signed-out page loaded fresh
  // doesn't pull focus past the skip link and header (review a11y-3).
  const moveFocus = useRef(false);
  const content = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // The records' Add and "Add a question": where focus goes once a Remove sheet has taken its row away.
  const addRecord = useRef<HTMLButtonElement>(null);
  const addQuestion = useRef<HTMLButtonElement>(null);
  const counter = useRef(0);
  // The device's Manila date when the record on show was asked for. Once the device's date has
  // moved past it, the page loads the record again before it shows or marks a dose (G2-10). It is
  // never compared with the record's today, which a phone's clock can be behind or ahead of.
  const loadedOn = useRef('');
  // Record loads on their way: a check for a new day waits for them, as a later load would drop their answers.
  const loading = useRef(0);
  const newDay = () => loadedOn.current !== '' && manilaDate(new Date().toISOString()) !== loadedOn.current;
  // Past the role's idle limit with no answer from the API, the page signs out as on a 401, asking
  // the server nothing. Back in view and still signed in, a QR code that is due renews; back in view
  // or in focus on a new Manila day, the record loads again (T12; review TB-R18; G2-10).
  const idle = useIdle(
    signedOut,
    () => {
      renewIfDue();
      dayCheck();
    },
    dayCheck,
  );

  const record = view.kind === 'patient' ? view.record : null;

  /** What the page shows for an answer that isn't the record (B21). */
  async function notRecord(answer: Extract<ApiAnswer<unknown>, { ok: false }>): Promise<View> {
    if (answer.status === 401) return { kind: 'out' };
    if (answer.status === 403) {
      const me = await api<{ role?: string; verified?: boolean; suspended?: boolean }>('GET', '/me');
      const role = me.ok ? me.data?.role : undefined;
      if (role === 'patient' || role === 'worker' || role === 'admin') idle.signedIn(role);
      // A verified, active health worker has My patients; a suspended one gets W4, as an unverified one does (DB17).
      if (me.ok && me.data?.role === 'worker' && me.data.verified && !me.data.suspended) return { kind: 'worker' };
      if (me.ok) return { kind: 'other' };
      if (me.status === 401) return { kind: 'out' };
      return { kind: 'failed', status: me.status };
    }
    return { kind: 'failed', status: answer.status };
  }

  /** notRecord's view on screen: signed out (a 403 whose GET /me answers 401) as on any 401, so no sheet stays (T12). */
  function showRefused(next: View) {
    if (next.kind === 'out') signedOut();
    else setView(next);
  }

  /**
   * The record. `keep`: a sheet is open, so a record that doesn't come (no answer, a 5xx) leaves
   * the page and the sheet as they were, with what was typed; a 401 still signs out, and a 403
   * still shows its view (G2-10).
   */
  async function load(keep = false): Promise<CareRecord | null> {
    const current = ticket('record');
    const on = manilaDate(new Date().toISOString());
    loading.current += 1;
    const answer = await api<CareRecord>('GET', '/care');
    loading.current -= 1;
    if (!current()) return null;
    if (answer.ok && answer.data && Array.isArray(answer.data.doses)) {
      idle.signedIn('patient');
      loadedOn.current = on;
      setView({ kind: 'patient', record: answer.data });
      return answer.data;
    }
    if (!answer.ok && answer.status === 401) {
      signedOut();
      return null;
    }
    if (keep && (answer.ok || answer.status !== 403)) return null;
    const next: View = answer.ok ? { kind: 'failed', status: answer.status } : await notRecord(answer);
    if (current()) showRefused(next);
    return null;
  }

  /** A record's part refused: no session is the signed-out state (B21), another role the record's answer. */
  async function partRefused(answer: Extract<ApiAnswer<unknown>, { ok: false }>, current: () => boolean): Promise<boolean> {
    if (answer.status === 401) {
      signedOut();
      return true;
    }
    if (answer.status === 403) {
      const next = await notRecord(answer);
      if (current()) showRefused(next);
      return true;
    }
    return false;
  }

  async function loadRecords(kind: RecordKind) {
    shown.current.tab = kind;
    const current = ticket('records');
    setRecords((r) => ({ kind, entries: r?.kind === kind ? r.entries : null, failed: false }));
    const answer = await api<{ entries?: Entry[] }>('GET', `/care/records?kind=${kind}`);
    if (!current()) return;
    if (!answer.ok && (await partRefused(answer, current))) return;
    setRecords({ kind, entries: answer.ok && Array.isArray(answer.data?.entries) ? answer.data.entries : null, failed: !answer.ok || !Array.isArray(answer.data?.entries) });
  }

  async function loadMonth(ym: string) {
    shown.current.ym = ym;
    const current = ticket('month');
    setMonth((m) => ({ ym, data: m?.ym === ym ? m.data : null, failed: false }));
    const answer = await api<Month>('GET', `/care/month?m=${ym}`);
    if (!current()) return;
    if (!answer.ok && (await partRefused(answer, current))) return;
    setMonth({ ym, data: answer.ok && Array.isArray(answer.data?.days) ? answer.data : null, failed: !answer.ok });
  }

  /** Signed out, by Log out, a 401 (a 403 whose GET /me answers 401 too) or the idle limit: nothing of the record stays, in view or in memory (T12). */
  function signedOut() {
    idle.signedOut();
    session.current += 1;
    loadedOn.current = '';
    pressed.current = null;
    setShareError(false);
    setSheet(null);
    setForm({});
    setRemoval(null);
    setMonth(null);
    setRecords(null);
    setName('');
    setTab('visits');
    shown.current = { ym: null, tab: 'visits' };
    setView({ kind: 'out' });
  }

  function retry() {
    setView({ kind: 'loading' });
    void start();
  }

  async function start() {
    const mine = session.current;
    const [loaded, me] = await Promise.all([load(), api<{ display_name?: unknown }>('GET', '/me')]);
    // A name from before a log-out or a restore stays away (review priv-3).
    if (mine === session.current && me.ok && typeof me.data?.display_name === 'string') setName(me.data.display_name);
    if (loaded) {
      void loadMonth(loaded.today.slice(0, 7));
      void loadRecords(shown.current.tab);
    }
  }

  /** After a change: the record again, the month on show if it's this month, and the records on show. */
  async function refresh() {
    const loaded = await load();
    if (!loaded) return;
    if (shown.current.ym === loaded.today.slice(0, 7)) void loadMonth(shown.current.ym);
    void loadRecords(shown.current.tab);
  }

  /** On a new Manila day: the record again, and the month and the records on show, whichever month it is, as their days moved on (G2-10). */
  async function reloadDay() {
    const loaded = await load(sheet !== null);
    if (!loaded) return;
    if (shown.current.ym) void loadMonth(shown.current.ym);
    void loadRecords(shown.current.tab);
  }

  /** Back into view or in focus, or a sheet closed: on a new Manila day, the record again, unless one is on its way (G2-10). */
  function dayCheck() {
    if (view.kind === 'patient' && loading.current === 0 && newDay()) void reloadDay();
  }

  /** Remove a medicine: it ends today (D2), so today's doses still show, and it leaves the list. */
  async function endMedicine(id: string) {
    if (!record) return;
    const from = document.activeElement;
    setRecordsError('');
    let answer = await api('POST', `/care/medicines/${id}/end`, { ends_on: record.today });
    // Past Manila's midnight the page's today is yesterday: the record's new today, once (review
    // mycare-remove-stale-today).
    if (!answer.ok && answer.status === 422) {
      const fresh = await load();
      if (fresh) answer = await api('POST', `/care/medicines/${id}/end`, { ends_on: fresh.today });
    }
    if (answer.ok || answer.status === 404 || answer.status === 409) {
      // Add takes focus once the record has redrawn, if focus is still where the press left it or
      // was lost; never if the person has moved on meanwhile.
      focusNext.current = 'add-record';
      onlyIfLost.current = true;
      pressed.current = from;
      await refresh();
      return;
    }
    if (answer.status === 401) {
      moveFocus.current = true;
      signedOut();
      return;
    }
    // A failed action outside a sheet: W2's line (the lead to confirm, review mycare-remove-copy).
    setRecordsError('eMark');
  }

  useEffect(() => {
    void start();
    // Back to a page the browser kept in memory, after a log-out elsewhere: nothing of the last
    // record shows while the server is asked again (P:846; review priv-2). Past the idle limit,
    // the page signs out first, and asks nothing (review TB-R18).
    const onShow = (event: PageTransitionEvent) => {
      if (idle.check() || !event.persisted) return;
      session.current += 1;
      setSheet(null);
      setForm({});
      setRemoval(null);
      setMonth(null);
      setRecords(null);
      setName('');
      setView({ kind: 'loading' });
      void start();
    };
    addEventListener('pageshow', onShow);
    return () => removeEventListener('pageshow', onShow);
  }, []);

  // ---------- Doses (MC:88-104): Mark and Undo; a 409 or 404 means the record moved on (B21) ----------

  async function mark(dose: Dose) {
    if (!record) return;
    setMarkError('');
    // Past the device's Manila midnight since the record loaded, the dose on show may be
    // yesterday's: the new day loads, and nothing is marked (G2-10).
    if (newDay()) {
      focusNext.current = `${dose.time_id}:shown`;
      await reloadDay();
      return;
    }
    // The day on show goes with it: the server refuses another as day_changed (G2-10).
    const body = { dose_on: record.today };
    const answer = dose.taken_at ? await api('DELETE', `/care/doses/${dose.time_id}`, body) : await api('PUT', `/care/doses/${dose.time_id}`, body);
    if (answer.ok || answer.status === 409 || answer.status === 404) {
      // Focus goes to the control that now shows for this dose (Undo after Mark, Mark after Undo);
      // after day_changed, to the one the new day shows.
      const dayChanged = !answer.ok && answer.error.code === 'day_changed';
      focusNext.current = `${dose.time_id}:${dayChanged ? 'shown' : dose.taken_at ? 'take' : 'undo'}`;
      await (dayChanged ? reloadDay() : refresh());
      return;
    }
    if (answer.status === 401) {
      moveFocus.current = true;
      signedOut();
      return;
    }
    // W2: the mark stays as it was; the owner's line, when there is one, says why.
    setMarkError('eMark');
  }

  // ---------- Sheets ----------

  function open(kind: SheetKind, values: Record<string, string>) {
    counter.current += 1;
    setForm(values);
    setSheetError('');
    setBusy(false);
    setSheet({ kind, key: counter.current, closing: false });
    if (kind === 'qr') {
      qrOpen.current = counter.current;
      void loadQr(counter.current);
    }
  }

  const close = () => setSheet((s) => (s ? { ...s, closing: true } : s));
  const closed = (key: number) => setSheet((s) => (s && s.key === key ? null : s));
  // A closed QR sheet asks for no more codes.
  useEffect(() => {
    if (sheet?.kind !== 'qr' || sheet.closing) {
      qrOpen.current = null;
      clearTimeout(renew.current);
    }
  }, [sheet?.kind, sheet?.closing]);
  useEffect(() => () => clearTimeout(renew.current), []);
  // A new day that came while a sheet was open: the record loads once it has closed (G2-10).
  useEffect(() => {
    if (!sheet) dayCheck();
  }, [sheet === null]);
  const set = (name: string) => (event: Event) => setForm((f) => ({ ...f, [name]: (event.currentTarget as HTMLInputElement).value }));

  /**
   * Sends a sheet's change; on success closes it and reloads, on failure keeps it open with what was typed (P:801).
   * `movedOn`: a refusal that means the record has moved on, so trying again can't help: it closes and reloads too.
   */
  async function send(key: number, request: Promise<ApiAnswer<unknown>>, fieldError: (fields: Readonly<Record<string, string>>) => string, refused?: (answer: ApiAnswer<unknown>) => string, movedOn?: (answer: ApiAnswer<unknown>) => boolean) {
    setBusy(true);
    setSheetError('');
    const answer = await request;
    // Closed while the server answered: the answer changes nothing on screen but the record.
    if (counter.current !== key) {
      if (answer.ok || movedOn?.(answer)) void refresh();
      return;
    }
    setBusy(false);
    if (answer.ok || movedOn?.(answer)) {
      close();
      // If the redraw takes the sheet's opener away, focus goes to the page heading.
      focusNext.current = 'heading';
      void refresh();
      return;
    }
    if (answer.status === 401) {
      moveFocus.current = true;
      signedOut();
      return;
    }
    setSheetError(refused?.(answer) || (answer.status === 422 && answer.error.fields ? fieldError(answer.error.fields) || t.eSave : t.eSave));
  }

  /** W20's line (W49), as the account page words it: eLocked1 for one minute, both filled. */
  function locked(retryAfter: number | undefined): string {
    const minutes = lockedMinutes(retryAfter);
    return fill(minutes === 1 ? eLocked1 : eLocked, { minutes: String(minutes) });
  }

  /** A health worker's code refused: W48 (W23's line) for no one, unverified, suspended or malformed alike; W49 when locked. */
  const codeRefused = (answer: ApiAnswer<unknown>): string =>
    answer.ok ? '' : answer.status === 404 || answer.status === 422 ? eCodeInvalid : answer.status === 429 ? locked(answer.retryAfter) : '';

  /** The code sheet's first step (DQ2): who the code names, before anything is shared (T5). */
  async function preview(key: number, code: string) {
    setBusy(true);
    setSheetError('');
    const answer = await api<{ display_name?: unknown; facility_id?: unknown }>('POST', '/care/shares/preview', { worker_code: code });
    if (counter.current !== key) return;
    setBusy(false);
    const data = answer.ok ? answer.data : null;
    if (data && typeof data.display_name === 'string') {
      const name = data.display_name;
      setForm((f) => ({ ...f, step: '2', name, facility: '' }));
      // The facility's name from the site's own list; the worker's name shows without it.
      if (typeof data.facility_id === 'string') {
        void facilityName(data.facility_id).then((facility) => {
          if (facility && counter.current === key) setForm((f) => ({ ...f, facility }));
        });
      }
      return;
    }
    if (!answer.ok && answer.status === 401) {
      moveFocus.current = true;
      signedOut();
      return;
    }
    setSheetError(codeRefused(answer) || t.eSave);
  }

  /**
   * My QR code (MC:278-284; DB8): a new one-time code from POST /care/patient-code, drawn once the
   * encoder has loaded, and a new one shortly before it expires while the sheet stays open. A
   * failure shows W52 (W2's line) in the sheet.
   */
  async function loadQr(key: number) {
    clearTimeout(renew.current);
    qrAt.current = null;
    const answer = await api<{ code?: unknown; expires_at?: unknown }>('POST', '/care/patient-code');
    if (qrOpen.current !== key) return;
    const data = answer.ok ? answer.data : null;
    if (data && typeof data.code === 'string' && typeof data.expires_at === 'string') {
      const code = data.code;
      try {
        const matrix = await qrMatrix(code);
        if (qrOpen.current !== key) return;
        setQr({ state: 'shown', code, path: qrPath(matrix), viewBox: qrViewBox(matrix) });
        setSheetError('');
      } catch {
        // The encoder didn't load (offline, say): the code as text still works.
        if (qrOpen.current !== key) return;
        setQr({ state: 'shown', code, path: '', viewBox: '' });
      }
      qrAt.current = Date.now();
      // Out of view, no request: renewIfDue asks once the page is back.
      renew.current = setTimeout(() => {
        if (document.visibilityState !== 'hidden') void loadQr(key);
      }, RENEW_AFTER_MS);
      return;
    }
    if (!answer.ok && answer.status === 401) {
      moveFocus.current = true;
      signedOut();
      return;
    }
    setQr({ state: 'failed' });
    setSheetError(t.eMark);
  }

  /** Back in view, and still signed in: the open sheet's code renews if its time came while out of view. */
  function renewIfDue() {
    const key = qrOpen.current;
    if (key !== null && qrAt.current !== null && Date.now() - qrAt.current >= RENEW_AFTER_MS) void loadQr(key);
  }

  /** Stop sharing (MC:226; P:730): at once, with no confirmation. A 404 or 409 means it's gone already (DB5). */
  async function stopSharing(id: string) {
    setShareError(false);
    const answer = await api('DELETE', `/care/shares/${id}`);
    if (answer.ok || answer.status === 404 || answer.status === 409) {
      focusNext.current = 'share-code';
      await refresh();
      return;
    }
    if (answer.status === 401) {
      moveFocus.current = true;
      signedOut();
      return;
    }
    // W50: W2's line; the share stays as it was.
    setShareError(true);
  }

  /** A row's Remove (MC20): the confirmation sheet, for that entry as the row shows it now. */
  function openRemove(target: Removal) {
    setRemoval(target);
    open('remove', {});
  }

  /**
   * The Remove sheet's Remove (MC20; plan 5.3's retract), with no PIN. Taken back (200), or gone
   * already or not the patient's (404, 409): the row leaves the list at once, so the sheet's opener
   * has gone when the sheet does and focus goes to the list's Add (fallbackFocus), and the record
   * reloads. A 403 reloads the record, whose answer says what shows (W4, or signed out). Anything
   * else keeps the sheet open with W2: nothing was typed, so W1's "what you typed" doesn't fit.
   */
  async function confirmRemove() {
    if (!sheet || !removal) return;
    const key = sheet.key;
    const { kind, entry } = removal;
    setBusy(true);
    setSheetError('');
    const answer = await api('POST', `/care/${kind}/${entry.id}/retract`, {});
    // Closed while the server answered: the answer changes nothing on screen but the record.
    if (counter.current !== key) {
      if (answer.ok) void refresh();
      return;
    }
    setBusy(false);
    if (answer.ok || answer.status === 404 || answer.status === 409) {
      // A sheet closed while the answer came has given focus back to the row's Remove, which goes
      // now: the list's Add takes it once the record has redrawn, if it is still lost then. With
      // the sheet still open, the sheet's own fallback gives Add focus as it closes.
      focusNext.current = kind === 'questions' ? 'add-question' : 'add-record';
      onlyIfLost.current = true;
      if (kind === 'questions') setView((v) => (v.kind === 'patient' ? { kind: 'patient', record: { ...v.record, questions: v.record.questions.filter((q) => q.id !== entry.id) } } : v));
      else setRecords((list) => (list?.entries ? { ...list, entries: list.entries.filter((e) => e.id !== entry.id) } : list));
      close();
      void refresh();
      return;
    }
    if (answer.status === 401) {
      moveFocus.current = true;
      signedOut();
      return;
    }
    if (answer.status === 403) {
      close();
      void refresh();
      return;
    }
    setSheetError(t.eMark);
  }

  /**
   * W5 for a field the API found too long (worker/validate.ts too_long), with that field's limit.
   * The limits are the sheet's own (worker/routes/care.ts): `note` is 120 on a medicine, 500 on a feeling.
   */
  const tooLong = (limits: Readonly<Record<string, number>>) => (fields: Readonly<Record<string, string>>) => {
    const field = Object.keys(limits).find((name) => fields[name] === 'too_long');
    return field ? fill(t.eTooLong, { max: String(limits[field]) }) : '';
  };

  function save() {
    if (!sheet) return;
    if (sheet.kind === 'remove') return void confirmRemove();
    const v = (name: string) => (form[name] ?? '').trim();
    if (sheet.kind === 'medicine') {
      if (!v('name') || !/^\d{2}:\d{2}$/.test(v('time'))) return setSheetError(t.eMed);
      const body = { name: v('name'), times: [v('time')], ...(v('amount') ? { amount: v('amount') } : {}), ...(v('note') ? { note: v('note') } : {}) };
      return void send(sheet.key, api('POST', '/care/medicines', body), (fields) => (fields.times || fields.name === 'required' ? t.eMed : tooLong(LIMITS.medicine)(fields)));
    }
    if (sheet.kind === 'stage') {
      const stage = form.stage as Stage | undefined;
      // Nothing chosen, or the stage it was: nothing to send.
      if (!stage || stage === record?.stage) return close();
      // A health worker recorded Treatment completed since the page loaded (MC37): the record shows it.
      return void send(sheet.key, api('POST', '/care/stage', { stage }), () => '', undefined, (answer) => !answer.ok && answer.error.code === 'treatment_completed');
    }
    if (sheet.kind === 'consultation') {
      if (!v('date') || !v('notes')) return setSheetError(t.eConsult);
      const body = { seen_on: v('date'), notes: v('notes'), ...(v('place') ? { place: v('place') } : {}), ...(v('who') ? { seen_by: v('who') } : {}), ...(v('next') ? { next_visit_on: v('next') } : {}) };
      return void send(sheet.key, api('POST', '/care/consultations', body), (fields) => tooLong(LIMITS.consultation)(fields) || (fields.seen_on || fields.notes || fields.next_visit_on ? t.eConsult : ''));
    }
    if (sheet.kind === 'result') {
      if (!v('date') || !v('text')) return setSheetError(t.eResult);
      return void send(sheet.key, api('POST', '/care/results', { result_on: v('date'), kind: v('kind'), text: v('text') }), (fields) => tooLong(LIMITS.result)(fields) || (fields.result_on || fields.text ? t.eResult : ''));
    }
    if (sheet.kind === 'feel') {
      const items = v('items') ? v('items').split(',') : [];
      if (!items.length) return setSheetError(t.eFeel);
      return void send(sheet.key, api('POST', '/care/feelings', { items, ...(v('note') ? { note: v('note') } : {}) }), tooLong(LIMITS.feeling));
    }
    if (sheet.kind === 'why') {
      if (!v('reason')) return setSheetError(t.eWhy);
      return void send(sheet.key, api('POST', '/care/missed-reasons', { missed_on: v('missed_on'), reason: v('reason') }), () => '');
    }
    if (sheet.kind === 'weight') {
      // No date: a weight is today's (B4). One decimal at most (W7), from 2 to 300 kg.
      const typed = v('kg').replace(',', '.');
      const kg = Number(typed);
      if (!/^\d+(\.\d+)?$/.test(typed) || !(kg >= 2 && kg <= 300)) return setSheetError(t.eKg);
      if (!/^\d+(\.\d)?$/.test(typed)) return setSheetError(t.eKgDecimals);
      return void send(sheet.key, api('POST', '/care/weights', { kg }), (fields) => (fields.kg ? t.eKg : ''));
    }
    if (sheet.kind === 'question') {
      if (!v('text')) return setSheetError(t.eQ);
      return void send(sheet.key, api('POST', '/care/questions', { text: v('text') }), tooLong(LIMITS.question));
    }
    if (sheet.kind === 'code') {
      // DQ2: step 1 shows who the code names; step 2 shares with them.
      if (!v('code')) return setSheetError(t.eCode);
      if (form.step !== '2') return void preview(sheet.key, v('code'));
      return void send(sheet.key, api('POST', '/care/shares', { worker_code: v('code') }), () => '', codeRefused);
    }
    if (sheet.kind === 'household') {
      // A blank total is eHome; a blank under-5 count is 0 (B24, MC:391).
      if (!v('total')) return setSheetError(t.eHome);
      const whole = (value: string) => (/^\d+$/.test(value) ? Number(value) : NaN);
      const total = whole(v('total'));
      const under5 = v('under5') ? whole(v('under5')) : 0;
      if (!(total >= 0 && total <= 40) || !(under5 >= 0)) return setSheetError(t.eHomeRange);
      if (under5 > total) return setSheetError(t.eHome5);
      return void send(sheet.key, api('PUT', '/care/household', { total, under_5: under5, checked: v('checked') || 'none' }), () => t.eHomeRange);
    }
  }

  /** "I feel fine" clears the others; any other choice clears "I feel fine" (MC:482). */
  function pickFeeling(item: Feeling) {
    setForm((f) => {
      const items = (f.items ? f.items.split(',') : []) as Feeling[];
      const on = items.includes(item);
      const rest = items.filter((i) => i !== 'fine');
      const next = item === 'fine' ? (on ? [] : ['fine']) : on ? rest.filter((i) => i !== item) : [...rest, item];
      return { ...f, items: next.join(',') };
    });
    setSheetError('');
  }

  async function logOut() {
    setLogoutError(false);
    const answer = await api('POST', '/auth/logout');
    if (answer.ok || answer.status === 401) {
      moveFocus.current = true;
      signedOut();
      return;
    }
    setLogoutError(true);
  }

  useEffect(() => {
    // After the person's own log-out (or a 401 after an action), focus goes to the new heading.
    if (view.kind === 'out' && moveFocus.current) {
      moveFocus.current = false;
      heading.current?.focus();
    }
  }, [view.kind]);

  // The code sheet's step 2: focus on its question, so who the code names is read next (DQ2).
  useEffect(() => {
    if (sheet?.kind === 'code' && form.step === '2') ask.current?.focus();
  }, [form.step]);

  // Once the record has redrawn after a change: focus where the change left it (focusNext).
  useEffect(() => {
    const target = focusNext.current;
    if (!target || view.kind !== 'patient') return;
    focusNext.current = null;
    const active = document.activeElement;
    const lost = !active || active === document.body || !active.isConnected || active === pressed.current;
    const keep = onlyIfLost.current && !lost;
    onlyIfLost.current = false;
    pressed.current = null;
    if (keep) return;
    if (target === 'heading') {
      if (lost) heading.current?.focus();
      return;
    }
    const [dose, act] = target.split(':');
    const element =
      act === 'shown'
        ? // Whichever of the dose's controls shows, Mark or Undo: the other is inert (G2-10).
          [...(content.current?.querySelectorAll<HTMLElement>(`[data-dose="${dose}"]`) ?? [])].find((e) => !e.closest('[inert]'))
        : content.current?.querySelector<HTMLElement>(
            target === 'add-record' || target === 'add-question' || target === 'share-code' ? `[data-act="${target}"]` : `[data-dose="${dose}"][data-act="${act}"]`,
          );
    if (element) element.focus();
    else if (lost) heading.current?.focus();
  }, [view]);

  // ---------- Drawing ----------

  const logoutButton = (
    <>
      <button type="button" class="c-link c-start" onClick={logOut}>
        {t.logout}
      </button>
      {logoutError && (
        <p class="c-err" role="alert" data-error="eLogout">
          {eLogout}
        </p>
      )}
    </>
  );

  if (view.kind === 'loading') {
    return (
      <div class="c-loading" role="status" aria-label={t.loading}>
        <h1 class="visually-hidden">{t.h1}</h1>
        <span class="tb-skel" />
        <span class="tb-skel" />
        <span class="tb-skel" />
        <span class="tb-skel" />
      </div>
    );
  }

  if (view.kind === 'failed') {
    return (
      <div class="c-panel c-narrow" role="alert">
        <h1 class="c-h1" ref={heading} tabindex={-1}>
          {t.h1}
        </h1>
        {/* No answer: the connection's line; an answer that is a failure (a 5xx, the kill switch's 503): W30's (B3). */}
        <p class="c-lede">{view.status === 0 ? t.errText : eUnavailable}</p>
        <button type="button" class="c-cap" onClick={retry}>
          {t.retry}
        </button>
        {/* With no record to show, the emergency line still does, as in the other short states (MC37). */}
        <p class="c-muted">{t.safety}</p>
      </div>
    );
  }

  if (view.kind === 'out') {
    return (
      <div class="c-panel c-gap-20 c-narrow c-enter">
        <h1 class="c-h1" ref={heading} tabindex={-1}>
          {t.h1}
        </h1>
        <p class="c-lede">{t.outLede}</p>
        <div class="c-actions">
          <a class="c-btn" href={accountHref}>
            {t.create}
          </a>
          {/* Straight to log-in (the account page opens on sign-up otherwise). */}
          <a class="c-cap" href={`${accountHref}#login`}>
            {t.login}
          </a>
        </div>
      </div>
    );
  }

  if (view.kind === 'worker') {
    return (
      <div class="c-panel c-narrow c-enter">
        <h1 class="c-h1" ref={heading} tabindex={-1}>
          {t.h1}
        </h1>
        <p class="c-lede">{t.docLede}</p>
        <a class="c-btn" href={patientsHref}>
          {t.goDoctor}
        </a>
        {/* The emergency line shows in every signed-in state (P:785). */}
        <p class="c-muted">{t.safety}</p>
        {logoutButton}
      </div>
    );
  }

  if (view.kind === 'other' || !record) {
    return (
      <div class="c-panel c-narrow c-enter">
        <h1 class="c-h1" ref={heading} tabindex={-1}>
          {t.h1}
        </h1>
        <p class="c-lede">{t.wrongRole}</p>
        <p class="c-muted">{t.safety}</p>
        {logoutButton}
      </div>
    );
  }

  const r = record;
  const today = r.today;
  const thisMonth = today.slice(0, 7);
  const firstMonth = r.treatment_start_on ? r.treatment_start_on.slice(0, 7) : thisMonth;
  const ym = month?.ym ?? thisMonth;
  const index = r.stage ? STAGES.indexOf(r.stage) : -1;
  const counts = month?.data ? monthCounts(month.data.days) : null;
  const next = r.next_visit;
  const feelNames = (x: { items: Feeling[]; note: string | null }) => x.items.map((item) => feel[item] ?? item).join(', ') + (x.note ? `. ${x.note}` : '');
  const feelToday = r.feeling_today;
  const w0 = r.weights[0];
  const wFirst = r.weight_first;
  // The change since the first weight ever (B2), once there is more than the one.
  const showChange = !!(w0 && wFirst && (r.weights.length > 1 || wFirst.weighed_on !== w0.weighed_on));
  const change = w0 && wFirst ? weightChange(w0.kg, wFirst.kg) : 0;
  const home = r.household;
  const tabInfo = TABS.find(([kind]) => kind === tab) ?? TABS[0];
  const entries = records?.kind === tab && records.entries ? records.entries.filter((e) => !('ends_on' in e) || e.ends_on === null) : null;
  const openAdd = () =>
    tab === 'visits'
      ? open('consultation', { date: today, place: '', who: '', notes: '', next: '' })
      : tab === 'results'
        ? open('result', { date: today, kind: 'xpert', text: '' })
        : open('medicine', { name: '', amount: '', time: '07:00', note: '' });
  const TITLES: Record<SheetKind, string> = {
    medicine: t.addM,
    stage: t.changeStage,
    consultation: t.addC,
    result: t.addR,
    feel: t.feelH,
    why: t.whySheet,
    weight: t.wtAdd,
    question: t.qAdd,
    household: t.homeH,
    code: t.shareCode,
    qr: t.qrTitle,
    remove: t.removeH,
  };
  /** Who added a medicine or a visit (MC37), after its date or times line. Only a role the API sent: no label is better than a wrong one. */
  const addedBy = (role: Role | undefined) => (role === 'patient' ? `, ${t.byYou}` : role === 'worker' ? `, ${t.byHw}` : '');
  /**
   * A visit's or a result's lines as its row shows them, and again in its Remove sheet. In the row,
   * `id` gives the date and the title ids, which its Remove is described by (as Stop sharing names its share).
   * A visit's line ends with who added it (MC37), outside the date's id, so its Remove is described as before.
   */
  const entryLines = (entry: Visit | Result, id?: string) =>
    'seen_on' in entry ? (
      <div class="c-entry">
        <span class="c-entry-meta">
          <span id={id ? `${id}-date` : undefined}>{[fmtDate(entry.seen_on, lang), entry.place].filter(Boolean).join(', ')}</span>
          {addedBy(entry.author_role)}
        </span>
        <span class="c-name" id={id ? `${id}-title` : undefined}>
          {entry.seen_by || t.consult}
        </span>
        <span class="c-body-17">{entry.notes + (entry.next_visit_on ? ` ${fill(t.nextLabel, { d: fmtDate(entry.next_visit_on, lang) })}` : '')}</span>
      </div>
    ) : (
      <div class="c-entry">
        <span class="c-entry-meta" id={id ? `${id}-date` : undefined}>
          {fmtDate(entry.result_on, lang)}
        </span>
        <span class="c-name" id={id ? `${id}-title` : undefined}>
          {kinds[entry.kind] ?? entry.kind}
        </span>
        <span class="c-body-17">{entry.text}</span>
      </div>
    );
  /** A question's asked line: when, and who answered or "Not answered yet." (MC:207). */
  const askedLine = (q: Question) =>
    `${fill(t.qAsked, { d: fmtDate(manilaDate(q.asked_at), lang) })} ${q.answer && q.answered_at ? fill(t.qAns, { who: q.answered_by_name || t.hw, d: fmtDate(manilaDate(q.answered_at), lang) }) : t.qWait}`;
  /** A visit's or a result's Remove: only on the patient's own (T15: a health worker's entry is theirs). */
  const removeEntry = (target: Removal, id: string) => (
    <button type="button" class="c-link c-none" aria-describedby={`${id}-date ${id}-title`} onClick={() => openRemove(target)}>
      {t.remove}
    </button>
  );

  return (
    <>
      <div ref={content} class="c-stack">
        <div class="c-titles">
          {name && <p class="c-eyebrow c-wrap-any">{fill(t.hello, { name })}</p>}
          <h1 class="c-h1" ref={heading} tabindex={-1}>
            {t.h1}
          </h1>
        </div>

        {/* Today's medicines (MC:83-123). No reminder row (N5). */}
        <section class="c-hero" aria-labelledby="today-h">
          <div class="c-head">
            <h2 id="today-h" class="c-h2">
              {t.todayH}
            </h2>
            <span class="c-muted">{fmtLong(today, lang)}</span>
          </div>
          {r.doses.length ? (
            <ul class="c-plain">
              {r.doses.map((dose) => (
                <li class="c-dose" key={dose.time_id}>
                  <div class="c-dose-top">
                    <div class="c-dose-text">
                      <span class="c-time">{fmtTime(dose.time)}</span>
                      <span class="c-name">{dose.name}</span>
                      <span class="c-muted">{[dose.amount, dose.note].filter(Boolean).join(', ')}</span>
                    </div>
                    <span class="c-mark" data-on={dose.taken_at ? '1' : '0'} aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    </span>
                  </div>
                  <div class="c-swap">
                    <button
                      type="button"
                      class="c-btn c-btn-block"
                      data-show={dose.taken_at ? '0' : '1'}
                      data-dose={dose.time_id}
                      data-act="take"
                      inert={!!dose.taken_at}
                      onClick={() => mark(dose)}
                    >
                      {t.take}
                    </button>
                    <div class="c-taken" data-show={dose.taken_at ? '1' : '0'} inert={!dose.taken_at}>
                      {/* Read with Undo, which takes focus after Mark (review a11y-2). */}
                      <span class="c-taken-at" id={`taken-${dose.time_id}`}>
                        {dose.taken_at ? fill(t.takenAt, { t: fmtInstantTime(dose.taken_at) }) : ''}
                      </span>
                      <button type="button" class="c-link" data-dose={dose.time_id} data-act="undo" aria-describedby={`taken-${dose.time_id}`} onClick={() => mark(dose)}>
                        {t.undo}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div class="c-empty">
              <p class="c-body">{t.noMeds}</p>
              <button type="button" class="c-cap" onClick={() => open('medicine', { name: '', amount: '', time: '07:00', note: '' })}>
                {t.addM}
              </button>
            </div>
          )}
          {markError && (
            <p class="c-err" role="alert" data-error={markError}>
              {t.eMark}
            </p>
          )}
        </section>

        {/* How I feel (MC:125-132): the server says which complaints to raise today (B17). */}
        <section class="c-card" aria-labelledby="feel-h">
          <div class="c-head">
            <h2 id="feel-h" class="c-h2">
              {t.feelH}
            </h2>
            {feelToday && <span class="c-muted">{t.feelToday}</span>}
          </div>
          <p class="c-body">{feelToday ? feelNames(feelToday) : t.feelAsk}</p>
          {!feelToday && r.feeling_last && <p class="c-muted c-wrap-any">{fill(t.feelLast, { d: fmtDate(r.feeling_last.feel_on, lang), x: feelNames(r.feeling_last) })}</p>}
          {feelToday?.flagged && <p class="c-err">{t.feelToday2}</p>}
          {feelToday && !feelToday.flagged && feelToday.items.some((item) => item !== 'fine') && <p class="c-muted c-16">{t.feelTellHw}</p>}
          {/* The emergency line beside how they feel, as at the end of the page; not in the sheet (MC37). */}
          <p class="c-safety">{t.safety}</p>
          <button type="button" class="c-cap c-start" onClick={() => open('feel', { items: feelToday ? feelToday.items.join(',') : '', note: feelToday?.note ?? '' })}>
            {feelToday ? t.feelEdit : t.feelAdd}
          </button>
        </section>

        {/* The newest missed day in the last 7 with no reason yet (MC:133-139). */}
        {r.missed_without_reason && (
          <section class="c-card" aria-labelledby="why-h">
            <h2 id="why-h" class="c-h2">
              {fill(t.whyTitle, { d: fmtLong(r.missed_without_reason.missed_on, lang) })}
            </h2>
            <p class="c-muted c-17">{t.whyNote}</p>
            <button type="button" class="c-cap c-start" onClick={() => open('why', { missed_on: r.missed_without_reason?.missed_on ?? '', reason: '' })}>
              {t.whyBtn}
            </button>
          </section>
        )}

        {/* My stage (MC:140-150). With no stage yet, no step text and no bar (D3). */}
        <section class="c-card" aria-labelledby="stage-h">
          <div class="c-head">
            <h2 id="stage-h" class="c-h2">
              {t.stageH}
            </h2>
            {r.stage && <span class="c-muted">{fill(t.stepOf, { n: String(index + 1) })}</span>}
          </div>
          <div class="c-strip" role="img" aria-label={r.stage ? `${fill(t.stepOf, { n: String(index + 1) })}: ${stages[r.stage]}` : t.stageH}>
            {stripSteps(index, STAGES.length).map((step, n) => (
              <Fragment key={STAGES[n]}>
                {n > 0 && <span class="l" data-on={step.line ? '1' : '0'} />}
                <span class="s" data-state={step.state}>
                  {n + 1}
                </span>
              </Fragment>
            ))}
          </div>
          {r.stage && <p class="c-stage">{stages[r.stage]}</p>}
          {r.stage && r.stage !== 'done' && r.progress && (
            <div class="c-titles c-gap-6">
              <Bar pct={r.progress.pct} />
              <span class="c-muted">{fill(t.dayOf, { d: String(r.progress.day), t: String(r.progress.total) })}</span>
            </div>
          )}
          {/* At "done", which only a health worker records (MC26), the patient can't change it: the line takes Update my stage's place (MC37). */}
          {r.stage === 'done' ? (
            <p class="c-muted">{t.doneByHw}</p>
          ) : (
            <button type="button" class="c-cap c-start" onClick={() => open('stage', { stage: r.stage ?? '' })}>
              {t.changeStage}
            </button>
          )}
        </section>

        {/* The month view (MC:152-164): from the month treatment started to this month. */}
        <section class="c-card" aria-labelledby="month-h">
          <div class="c-head c-head--center">
            <h2 id="month-h" class="c-h2 c-grow">
              {fmtMonth(ym, lang)}
            </h2>
            <button type="button" class="c-iconbtn" aria-label={t.prevM} disabled={ym <= firstMonth} onClick={() => loadMonth(addMonths(ym, -1))}>
              <span aria-hidden="true">‹</span>
            </button>
            <button type="button" class="c-iconbtn" aria-label={t.nextM} disabled={ym >= thisMonth} onClick={() => loadMonth(addMonths(ym, 1))}>
              <span aria-hidden="true">›</span>
            </button>
          </div>
          {month?.failed ? (
            <div class="c-panel">
              <p class="c-body">{t.errText}</p>
              <button type="button" class="c-cap" onClick={() => loadMonth(ym)}>
                {t.retry}
              </button>
            </div>
          ) : (
            <>
              {(() => {
                const sum = counts ? (counts.full + counts.missed ? fill(t.monthSum, { n: String(counts.full), m: String(counts.full + counts.missed), x: String(counts.missed) }) : t.monthNone) : '';
                return (
                  <>
                    <div class="c-cal" role="img" aria-label={sum || fmtMonth(ym, lang)}>
                      {(['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'] as const).map((d) => (
                        <span class="c-cal-h" key={d}>
                          {dow[d]}
                        </span>
                      ))}
                      {month?.data &&
                        monthCells(ym, month.data.days, today).map((cell, i) => (
                          <span class="c-day" data-s={cell.s} data-today={cell.today ? '1' : '0'} key={i}>
                            <span>{cell.n}</span>
                          </span>
                        ))}
                    </div>
                    <p class="c-body-17">{sum}</p>
                  </>
                );
              })()}
              <p class="c-key">
                <span>
                  <i data-s="1" />
                  {t.kTaken}
                </span>
                <span>
                  <i data-s="0" />
                  {t.kMissed}
                </span>
                <span>
                  <i data-s="t" />
                  {t.kToday}
                </span>
              </p>
            </>
          )}
        </section>

        {/* The next visit (MC:166-176): See this place only with a place from the list. */}
        <section class="c-card" aria-labelledby="next-h">
          <h2 id="next-h" class="c-h2">
            {t.nextH}
          </h2>
          {next ? (
            <>
              <div class="c-next">
                <span class="c-date" aria-hidden="true">
                  <b>{fmtDayOfMonth(next.on)}</b>
                  <span>{fmtMonthShort(next.on, lang)}</span>
                </span>
                <div class="c-titles c-grow">
                  <p class="c-name">{fmtLong(next.on, lang)}</p>
                  {next.place && <p class="c-place">{next.place}</p>}
                </div>
              </div>
              {next.place_id && (
                <a class="c-cap c-start" href={href('place', lang, { id: next.place_id })}>
                  {t.seePlace}
                </a>
              )}
            </>
          ) : (
            <p class="c-muted c-17">{t.noNext}</p>
          )}
        </section>

        {/* My weight (MC:178-188): no date field (B4); the change from the first weight (B2). */}
        <section class="c-card" aria-labelledby="wt-h">
          <h2 id="wt-h" class="c-h2">
            {t.wtH}
          </h2>
          {w0 ? (
            <div class="c-weight">
              <div class="c-titles c-gap-4">
                <span class="c-time">{`${w0.kg.toFixed(1)} kg`}</span>
                {showChange && wFirst && (
                  <span class="c-body-17">{fill(change > 0 ? t.wtUp : change < 0 ? t.wtDown : t.wtSame, { n: Math.abs(change).toFixed(1), d: fmtDate(wFirst.weighed_on, lang) })}</span>
                )}
                <span class="c-muted">{fill(t.wtWhen, { d: fmtDate(w0.weighed_on, lang) })}</span>
              </div>
              {r.weights.length > 1 && <Spark heights={weightBars(r.weights)} />}
            </div>
          ) : (
            <p class="c-muted c-17">{t.wtNone}</p>
          )}
          <button type="button" class="c-cap c-start" onClick={() => open('weight', { kg: '' })}>
            {t.wtAdd}
          </button>
        </section>

        {/* My records (MC:189-201): visits, results and medicines; the first page of each (B20). */}
        <section class="c-section" aria-labelledby="rec-h">
          <h2 id="rec-h" class="c-h2">
            {t.recH}
          </h2>
          <div class="c-seg c-seg--3" role="group" aria-label={t.recH}>
            {TABS.map(([kind, label]) => (
              <button
                type="button"
                key={kind}
                aria-pressed={tab === kind ? 'true' : 'false'}
                onClick={() => {
                  setTab(kind);
                  setRecordsError('');
                  void loadRecords(kind);
                }}
              >
                {t[label]}
              </button>
            ))}
          </div>
          {records?.kind === tab && records.failed ? (
            <div class="c-panel">
              <p class="c-body">{t.errText}</p>
              <button type="button" class="c-cap" onClick={() => loadRecords(tab)}>
                {t.retry}
              </button>
            </div>
          ) : entries === null ? null : entries.length ? (
            <ul class="c-list">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <div class="c-row c-row--top">
                    {'seen_on' in entry ? (
                      <>
                        {entryLines(entry, `visit-${entry.id}`)}
                        {entry.author_role === 'patient' && removeEntry({ kind: 'consultations', entry }, `visit-${entry.id}`)}
                      </>
                    ) : 'result_on' in entry ? (
                      <>
                        {entryLines(entry, `result-${entry.id}`)}
                        {entry.author_role === 'patient' && removeEntry({ kind: 'results', entry }, `result-${entry.id}`)}
                      </>
                    ) : (
                      <>
                        <div class="c-entry">
                          {/* Who added it ends the times line (MC37), outside the times' id. */}
                          <span class="c-entry-meta">
                            <span id={`med-${entry.id}-times`}>{entry.times.map(fmtTime).join(', ')}</span>
                            {addedBy(entry.entered_by_role)}
                          </span>
                          <span class="c-name" id={`med-${entry.id}-name`}>
                            {entry.name}
                          </span>
                          <span class="c-body-17">{[entry.amount, entry.note].filter(Boolean).join(', ')}</span>
                        </div>
                        {/* Only the patient's own: a health worker's medicine is theirs to end (decision 4).
                            Which medicine each Remove ends, read with it, as Stop sharing names its share. */}
                        {entry.entered_by_role === 'patient' && (
                          <button type="button" class="c-link c-none" aria-describedby={`med-${entry.id}-times med-${entry.id}-name`} onClick={() => endMedicine(entry.id)}>
                            {t.remove}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p class="c-muted c-17">{t.empty}</p>
          )}
          {recordsError && (
            <p class="c-err" role="alert" data-error={recordsError}>
              {t.eMark}
            </p>
          )}
          <button type="button" class="c-cap c-start" data-act="add-record" ref={addRecord} onClick={openAdd}>
            {t[tabInfo[2]]}
          </button>
        </section>

        {/* Questions for my health worker (MC:203-214). */}
        <section class="c-card" aria-labelledby="q-h">
          <h2 id="q-h" class="c-h2">
            {t.qH}
          </h2>
          {r.questions.length ? (
            <ul class="c-plain">
              {r.questions.map((q) => (
                <li class="c-q" key={q.id}>
                  <span class="c-q-text" id={`question-${q.id}-text`}>
                    {q.text}
                  </span>
                  {q.answer && <span class="c-body-17">{q.answer}</span>}
                  <span class="c-muted c-wrap-any" id={`question-${q.id}-asked`}>
                    {askedLine(q)}
                  </span>
                  {/* Only while unanswered: an answer is the health worker's entry (T15), and the API refuses it (409). */}
                  {!q.answer && (
                    <button type="button" class="c-link c-start" aria-describedby={`question-${q.id}-text question-${q.id}-asked`} onClick={() => openRemove({ kind: 'questions', entry: q })}>
                      {t.remove}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p class="c-muted c-17">{t.qNote}</p>
          )}
          {/* And beside the questions (MC37). */}
          <p class="c-safety">{t.safety}</p>
          <button type="button" class="c-cap c-start" data-act="add-question" ref={addQuestion} onClick={() => open('question', { text: '' })}>
            {t.qAdd}
          </button>
        </section>

        {/* People I live with (MC:215-220). */}
        <section class="c-card" aria-labelledby="home-h">
          <h2 id="home-h" class="c-h2">
            {t.homeH}
          </h2>
          <p class="c-body">{home ? fill(t.homeText, { n: String(home.total), k: String(home.under_5), c: checked[home.checked] ?? '' }) : t.homeNone}</p>
          <p class="c-muted">{t.homeNote}</p>
          <button
            type="button"
            class="c-cap c-start"
            onClick={() => open('household', home ? { total: String(home.total), under5: String(home.under_5), checked: home.checked } : { total: '', under5: '', checked: 'none' })}
          >
            {home ? t.homeEdit : t.homeAdd}
          </button>
        </section>

        {/* Who can see my record (MC:221-233; phase D). */}
        <section class="c-card" aria-labelledby="share-h">
          <h2 id="share-h" class="c-h2">
            {t.shareH}
          </h2>
          <p class="c-muted">{t.shareNote}</p>
          {r.shares.length > 0 && (
            <ul class="c-plain">
              {r.shares.map((share) => (
                <li class="c-share" key={share.id}>
                  <div class="c-share-who">
                    <span class="c-share-name" id={`share-${share.id}`}>
                      {share.display_name}
                    </span>
                    <span class="c-muted">{fill(t.since, { d: fmtDate(manilaDate(share.since), lang) })}</span>
                  </div>
                  {/* Which share each Stop sharing ends, read with it. */}
                  <button type="button" class="c-link" aria-describedby={`share-${share.id}`} onClick={() => void stopSharing(share.id)}>
                    {t.stop}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {shareError && (
            <p class="c-err" role="alert" data-error="eMark">
              {t.eMark}
            </p>
          )}
          <div class="c-share-acts">
            <button type="button" class="c-cap" data-act="share-code" onClick={() => open('code', { code: '', step: '1' })}>
              {t.shareCode}
            </button>
            <button
              type="button"
              class="c-cap"
              onClick={() => {
                setQr({ state: 'loading' });
                open('qr', {});
              }}
            >
              {t.showQr}
            </button>
          </div>
        </section>

        {/* The end of the page (MC:235-239): the safety line and Log out. The demo line is dropped (B11). */}
        <div class="c-titles c-gap-10">
          <p class="c-safety">{t.safety}</p>
          {logoutButton}
        </div>
      </div>

      {sheet && (
        <FormSheet
          key={sheet.key}
          title={TITLES[sheet.kind]}
          cancelLabel={sheet.kind === 'qr' ? t.close : t.cancel}
          saveLabel={sheet.kind === 'qr' ? undefined : sheet.kind === 'code' && form.step === '2' ? t.shareConfirm : sheet.kind === 'remove' ? t.remove : t.save}
          busy={busy}
          error={sheetError.text}
          errorKey={sheetError.n}
          closing={sheet.closing}
          onSave={save}
          onClose={close}
          onClosed={() => closed(sheet.key)}
          background={content}
          // A removed row has gone with its Remove: focus goes to the Add that enters it again.
          fallbackFocus={sheet.kind === 'remove' ? (removal?.kind === 'questions' ? addQuestion : addRecord) : heading}
        >
          {sheet.kind === 'remove' && removal && (
            // MC20: the entry as its row shows it, then W78 and W79. No fields, so Remove is the one choice.
            <>
              {removal.kind === 'questions' ? (
                <div class="c-entry">
                  <span class="c-q-text">{removal.entry.text}</span>
                  <span class="c-muted c-wrap-any">{askedLine(removal.entry)}</span>
                </div>
              ) : (
                entryLines(removal.entry)
              )}
              <p class="c-body">{t.removeText}</p>
              <p class="c-muted">{t.removeFix}</p>
            </>
          )}
          {sheet.kind === 'medicine' && (
            <>
              <Field label={t.fMed}>{(attrs) => <input {...attrs} type="text" autocomplete="off" value={form.name} onInput={set('name')} />}</Field>
              <Field label={t.fAmount}>{(attrs) => <input {...attrs} type="text" autocomplete="off" value={form.amount} onInput={set('amount')} />}</Field>
              <Field label={t.fTime}>{(attrs) => <input {...attrs} type="time" value={form.time} onInput={set('time')} />}</Field>
              <Field label={t.fNote}>{(attrs) => <input {...attrs} type="text" autocomplete="off" value={form.note} onInput={set('note')} />}</Field>
            </>
          )}
          {sheet.kind === 'consultation' && (
            <>
              <Field label={t.fDate}>{(attrs) => <input {...attrs} type="date" value={form.date} onInput={set('date')} />}</Field>
              <Field label={t.fPlace}>{(attrs) => <input {...attrs} type="text" autocomplete="off" value={form.place} onInput={set('place')} />}</Field>
              <Field label={t.fWho}>{(attrs) => <input {...attrs} type="text" autocomplete="off" value={form.who} onInput={set('who')} />}</Field>
              <Field label={t.fNotes}>{(attrs) => <textarea {...attrs} value={form.notes} onInput={set('notes')} />}</Field>
              <Field label={t.fNext}>{(attrs) => <input {...attrs} type="date" value={form.next} onInput={set('next')} />}</Field>
            </>
          )}
          {sheet.kind === 'result' && (
            <>
              <Field label={t.fDate}>{(attrs) => <input {...attrs} type="date" value={form.date} onInput={set('date')} />}</Field>
              <Field label={t.fKind}>
                {(attrs) => (
                  <select {...attrs} value={form.kind} onChange={set('kind')}>
                    {KINDS.map((kind) => (
                      <option value={kind} key={kind}>
                        {kinds[kind]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label={t.fResult}>{(attrs) => <input {...attrs} type="text" autocomplete="off" value={form.text} onInput={set('text')} />}</Field>
            </>
          )}
          {sheet.kind === 'feel' && (
            <>
              <PickList multiple choices={FEELINGS.map((item) => ({ key: item, label: feel[item] }))} chosen={(form.items ? form.items.split(',') : []) as Feeling[]} onPick={pickFeeling} />
              <Field label={t.fFeelNote}>{(attrs) => <textarea {...attrs} value={form.note} onInput={set('note')} />}</Field>
            </>
          )}
          {sheet.kind === 'why' && (
            <PickList
              multiple={false}
              choices={REASONS.map((reason) => ({ key: reason, label: why[reason] }))}
              chosen={form.reason ? [form.reason as Reason] : []}
              onPick={(reason) => {
                setForm((f) => ({ ...f, reason }));
                setSheetError('');
              }}
            />
          )}
          {sheet.kind === 'weight' && <Field label={t.fKg}>{(attrs) => <input {...attrs} type="text" inputMode="decimal" autocomplete="off" value={form.kg} onInput={set('kg')} />}</Field>}
          {sheet.kind === 'question' && <Field label={t.fQ}>{(attrs) => <textarea {...attrs} value={form.text} onInput={set('text')} />}</Field>}
          {sheet.kind === 'household' && (
            <>
              <Field label={t.fHomeN}>{(attrs) => <input {...attrs} type="text" inputMode="numeric" autocomplete="off" value={form.total} onInput={set('total')} />}</Field>
              <Field label={t.fHome5}>{(attrs) => <input {...attrs} type="text" inputMode="numeric" autocomplete="off" value={form.under5} onInput={set('under5')} />}</Field>
              <Field label={t.fHomeC}>
                {(attrs) => (
                  <select {...attrs} value={form.checked} onChange={set('checked')}>
                    {CHECKED.map((value) => (
                      <option value={value} key={value}>
                        {value === 'all' ? t.hAll : value === 'some' ? t.hSome : t.hNone}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </>
          )}
          {sheet.kind === 'qr' && (
            // The QR holds only the code as shown (P:834), drawn as one path set as an attribute.
            <div class="c-mycode">
              {qr.state === 'shown' ? (
                <>
                  {qr.path && (
                    <div class="c-qr" role="img" aria-label={t.qrAria}>
                      <svg viewBox={qr.viewBox} aria-hidden="true">
                        <path d={qr.path} />
                      </svg>
                    </div>
                  )}
                  <p class="c-codebig">{qr.code}</p>
                  <p class="c-muted">{t.qrNote}</p>
                  <p class="c-muted">{t.codeOnce}</p>
                </>
              ) : (
                qr.state === 'loading' && <span class="tb-skel c-skel-qr" aria-hidden="true" />
              )}
            </div>
          )}
          {sheet.kind === 'code' &&
            (form.step === '2' ? (
              // Step 2 (DQ2; T5): who the code names, then Share. Focus comes here from Save.
              <div class="c-titles c-gap-6">
                <p class="c-body c-ask" ref={ask} tabindex={-1}>
                  {t.shareAsk}
                </p>
                <p class="c-name">{form.name}</p>
                {form.facility && <p class="c-muted">{form.facility}</p>}
              </div>
            ) : (
              <Field label={t.codeLabel}>
                {(attrs) => <input {...attrs} type="text" autocomplete="off" autocapitalize="characters" spellcheck={false} value={form.code} onInput={set('code')} />}
              </Field>
            ))}
          {sheet.kind === 'stage' && (
            <>
              <PickList
                multiple={false}
                choices={PATIENT_STAGES.map((stage) => ({ key: stage, label: stages[stage] }))}
                chosen={form.stage ? [form.stage as Stage] : []}
                onPick={(stage) => setForm({ stage })}
              />
              {/* Under the four, why Treatment completed isn't one of them (MC37). */}
              <p class="c-muted">{t.doneByHw}</p>
            </>
          )}
        </FormSheet>
      )}
    </>
  );
}
