// My patients, a health worker's page (MY-CARE-PLAN 6.1; design/v8/Doctor.dc.html, "DR" below;
// phase D). The list and each record are the server's (GET /worker/patients and
// /worker/patients/{pid}); the "needs a check-in" status comes from the API and is never worked
// out here (4.1). States: loading (DR:42-49), failed (errText with no answer, W30's line for a
// failure; Try again; DR:50-56), the gate for anyone who isn't a health worker, signed out, a
// patient or an admin (DR:57-63; DB24), and W36 (MC8) for a health worker not verified yet or
// suspended. Every signed-in state shows the emergency line and Log out (P:789). The list and the
// record sit side by side from 64em, with a record always open (DR:309); below it, one at a time,
// and Back returns to the list (DB26: the chosen patient lives here, never in the URL).
//
// The sheets (DR:147-197; D9, D11) are My care's FormSheet: Add a patient (my code as text, or
// theirs scanned or typed), Add a note, Update stage, Log a check-in and Answer, and the confirmation
// before a health worker removes their own note (MC20). A failed save keeps the sheet open with
// what was typed (P:801); a saved one reloads the list and the record, and a redeemed code opens
// the new patient's record (DB5). Each record sheet is bound to the patient it was opened for, and
// names them first (G2-6): its write goes to that patient only, and if they've left the list, it
// sends nothing and closes, as SHARED's 404 does (DB22). Nothing is ever redirected to another.
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { careChecked, careFeel, careKind, careStage, careWhy } from '../../content/mycare.ts';
import type { careHow, careStatus, myPatients } from '../../content/patients.ts';
import { fill } from '../../content/types.ts';
import { api, type ApiAnswer } from '../../lib/care/api.ts';
import { fmtDate, manilaDate, stripSteps } from '../../lib/care/format.ts';
import { LIMITS } from '../../lib/care/limits.ts';
import { lockedMinutes, unavailable } from '../../lib/care/login.ts';
import { dot, groups, lastFollow, rowMeta, shown, whyLine, type Filter, type Group, type PatientList, type PatientRecord } from '../../lib/care/patients.ts';
import type { Lang } from '../../lib/i18n.ts';
import { Field, FormSheet, PickList } from './FormSheet.tsx';
import { useIdle } from './idle.ts';
import { Bar } from './parts.tsx';
import { Scanner } from './Scanner.tsx';

type Text<D> = { [K in keyof D]: string };

export interface PatientsProps {
  lang: Lang;
  t: Text<typeof myPatients>;
  status: Text<typeof careStatus>;
  stages: Text<typeof careStage>;
  kinds: Text<typeof careKind>;
  feel: Text<typeof careFeel>;
  why: Text<typeof careWhy>;
  checked: Text<typeof careChecked>;
  how: Text<typeof careHow>;
  /** My care's emergency line (W37: the lead's reuse). */
  safety: string;
  /** W29, a failed log-out (W38: the lead's reuse). */
  eLogout: string;
  /** W30's lines, for a record or the worker's own code that fails to load (W40: the lead's reuse). */
  eUnavailable: string;
  eOffline: string;
  /** W1, a save that fails (W41), and W5, text too long with {max} (W42): My care's lines. */
  eSave: string;
  eTooLong: string;
  /** Remove, the health worker's own note's control and its sheet's button, and W2, a removal that fails (MC20): My care's lines, as W1 is. */
  remove: string;
  eMark: string;
  /** W23, a patient code no good (W44), and W20, too many tries (W45): the account page's lines. */
  eCodeInvalid: string;
  eLocked: string;
  eLocked1: string;
  accountHref: string;
}

const STAGES = ['screening', 'testing', 'intensive', 'continuation', 'done'] as const;
/** How a check-in was made (the Worker's CHECK_IN_HOWS; careHow's keys). */
const HOWS = ['call', 'text', 'visit'] as const;
const FILTERS: readonly Filter[] = ['all', 'check', 'feel', 'ok'];
/** DR:204, :254: side by side from 1024px (64em). */
const WIDE = '(min-width: 64em)';

/** `failed` keeps the status the list failed with: 0, no answer at all. */
type View = { kind: 'loading' } | { kind: 'failed'; status: number } | { kind: 'gate' } | { kind: 'notAllowed' } | { kind: 'list'; list: PatientList };
type Detail = { id: string; record: PatientRecord | null; failed: false | 'eOffline' | 'eUnavailable' } | null;

/** The sheets (DR:147-197), one at a time, and the confirmation before a Remove (MC20). */
type SheetKind = 'add' | 'note' | 'stage' | 'follow' | 'answer' | 'remove';
/** The note a Remove sheet takes back, as its row showed it when the sheet opened. */
type Removal = Group['items'][number] & { noteId: string };
interface Sheet {
  kind: SheetKind;
  /** A new one for each opening, so a sheet opened as the last one closes starts fresh (P:805). */
  key: number;
  closing: boolean;
  /** The patient a record sheet was opened for, by id, with the name it shows (G2-6); none for Add a patient. */
  patient: { id: string; name: string } | null;
}
/** The worker's own code in Add a patient's first tab: loading, shown, or failed (W30's line). */
type MyCode = { state: 'loading' } | { state: 'shown'; code: string } | { state: 'failed'; key: 'eOffline' | 'eUnavailable' };

function Dots({ states, label }: { states: string[]; label?: string }) {
  return (
    <span class="c-dots" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' })}>
      {states.map((state, i) => (
        <span class="c-dot" data-on={state} key={i} />
      ))}
    </span>
  );
}

export default function Patients(props: PatientsProps) {
  const { lang, t, status, stages, kinds, feel, why, checked, how, safety, eLogout, eUnavailable, eOffline, accountHref } = props;
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [filter, setFilter] = useState<Filter>('all');
  const [chosen, setChosen] = useState('');
  // The patient a wide screen opened by itself (DR:309), kept by id apart from `chosen`, so a page
  // that narrows still opens on the list: while they're in the list, a reload, a re-sort or a chip
  // leaves their record open (G2-6).
  const opened = useRef('');
  const [detail, setDetail] = useState<Detail>(null);
  const [wide, setWide] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sheetError, setError] = useState({ text: '', n: 0 });
  const [myCode, setMyCode] = useState<MyCode>({ state: 'loading' });
  // The note the Remove sheet is for, while it's open (MC20).
  const [removal, setRemoval] = useState<Removal | null>(null);
  // A new number for each tap on "Scan their code": each tap starts the camera afresh (P:839).
  const [scanTap, setScanTap] = useState(0);
  const counter = useRef(0);
  const content = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const nameHeading = useRef<HTMLHeadingElement>(null);
  // "Add a note": where focus goes once a Remove sheet has taken its note away.
  const addNote = useRef<HTMLButtonElement>(null);
  // Set by the person's own action, so a fresh visit doesn't pull focus past the header.
  const moveFocus = useRef<'h1' | 'name' | null>(null);
  // After a save: once the sheet has gone and the reloaded record has landed, focus that was lost
  // (its opener, an Answer button, gone with the question answered) goes to the record's name.
  // afterSave waits for the reload; restore is then checked once the sheet is gone too.
  const afterSave = useRef(false);
  const restore = useRef(false);
  // After a note's Remove, the patient it was taken from: focus lost with the note (its sheet closed
  // before the answer came) goes to their "Add a note" instead, if their record is the one shown.
  const removedFrom = useRef('');
  const selectedNow = useRef('');
  // Only the newest answer of each kind counts (lists, records), and none from before a log-out
  // or a restore from memory (session).
  const session = useRef(0);
  const lists = useRef(0);
  const records = useRef(0);
  const labels = { stages, kinds, feel, why, checked, how };
  // Past a health worker's idle limit with no answer from the API, the page signs out as on a 401,
  // asking the server nothing (T12; review TB-R18).
  const idle = useIdle(signedOut);

  async function load() {
    const mine = { session: session.current, n: ++lists.current };
    const answer = await api<PatientList>('GET', '/worker/patients');
    if (mine.session !== session.current || mine.n !== lists.current) return;
    if (answer.ok && answer.data && Array.isArray(answer.data.patients)) {
      // With no record open (a phone's list), the list is what a save reloads.
      if (!selectedNow.current) landed();
      idle.signedIn('worker');
      return setView({ kind: 'list', list: answer.data });
    }
    if (!answer.ok && answer.status === 401) return signedOut();
    // WORKER's refusals (worker/access.ts): another role is the gate; a worker who can't act yet is W36.
    if (!answer.ok && answer.status === 403) {
      if (answer.error.code === 'wrong_role') return setView({ kind: 'gate' });
      idle.signedIn('worker');
      return setView({ kind: 'notAllowed' });
    }
    setView({ kind: 'failed', status: answer.status });
  }

  async function open(id: string) {
    const mine = { session: session.current, n: ++records.current };
    setDetail((d) => ({ id, record: d?.id === id ? d.record : null, failed: false }));
    const answer = await api<PatientRecord>('GET', `/worker/patients/${id}`);
    if (mine.session !== session.current || mine.n !== records.current) return;
    if (answer.ok && answer.data && Array.isArray(answer.data.days)) {
      landed();
      return setDetail({ id, record: answer.data, failed: false });
    }
    if (!answer.ok && answer.status === 401) return signedOut();
    // A share stopped, or the worker's status changed: the list again, without that patient at
    // once (DB22). Focus goes to the list's heading if the person had picked them.
    if (!answer.ok && (answer.status === 404 || answer.status === 403)) {
      if (id === chosen) moveFocus.current = 'h1';
      if (id === opened.current) opened.current = '';
      setChosen('');
      setDetail(null);
      setView((v) => (v.kind === 'list' ? { kind: 'list', list: { ...v.list, patients: v.list.patients.filter((p) => p.id !== id) } } : v));
      void load();
      return;
    }
    setDetail({ id, record: null, failed: unavailable(answer.status) });
  }

  /** A reload after a save has landed: focus may be checked once the sheet is gone. */
  function landed() {
    if (!afterSave.current) return;
    afterSave.current = false;
    restore.current = true;
  }

  /** Signed out, by Log out, a 401 or the idle limit: nothing of the list or a record stays (T12). */
  function signedOut() {
    idle.signedOut();
    session.current += 1;
    counter.current += 1;
    removedFrom.current = '';
    setSheet(null);
    setForm({});
    setRemoval(null);
    setChosen('');
    opened.current = '';
    setDetail(null);
    setFilter('all');
    setView({ kind: 'gate' });
  }

  function retry() {
    setView({ kind: 'loading' });
    void load();
  }

  async function logOut() {
    setLogoutError(false);
    const answer = await api('POST', '/auth/logout');
    if (answer.ok || answer.status === 401) {
      moveFocus.current = 'h1';
      signedOut();
      return;
    }
    setLogoutError(true);
  }

  /** A row picked: on a phone the record replaces the list, from the top, with focus on the name (DR:309-311). */
  function pick(id: string) {
    setChosen(id);
    if (!wide) {
      moveFocus.current = 'name';
      scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function back() {
    setChosen('');
    moveFocus.current = 'h1';
    scrollTo({ top: 0, behavior: 'instant' });
  }

  /** The list and the open record again, after a change (a status may have moved). */
  function refresh() {
    void load();
    if (selected) void open(selected);
  }

  // ---------- Sheets (DR:147-197) ----------

  function openSheet(kind: SheetKind, values: Record<string, string>) {
    counter.current += 1;
    setForm(values);
    setSheetError('');
    setBusy(false);
    // A record sheet takes the patient on show now: its name from the list, as their row shows it.
    const name = list?.patients.find((p) => p.id === selected)?.display_name ?? record?.display_name ?? '';
    setSheet({ kind, key: counter.current, closing: false, patient: kind === 'add' || !selected ? null : { id: selected, name } });
    if (kind === 'add') void loadMyCode(counter.current);
  }

  const close = () => setSheet((s) => (s ? { ...s, closing: true } : s));
  const closed = (key: number) => setSheet((s) => (s && s.key === key ? null : s));
  const set = (name: string) => (event: Event) => {
    setForm((f) => ({ ...f, [name]: (event.currentTarget as HTMLInputElement).value }));
  };

  /** One error line in the sheet; a new number each time, so the same line is read out again. */
  function setSheetError(text: string) {
    setError((e) => ({ text, n: text ? e.n + 1 : e.n }));
  }

  /** "Show my code": the worker's own code from GET /worker (routes/worker.ts), shown only once verified (T5). */
  async function loadMyCode(key: number) {
    setMyCode({ state: 'loading' });
    const answer = await api<{ share_code?: string }>('GET', '/worker');
    if (counter.current !== key) return;
    if (answer.ok && answer.data && typeof answer.data.share_code === 'string') return setMyCode({ state: 'shown', code: answer.data.share_code });
    if (!answer.ok && answer.status === 401) return signedOut();
    setMyCode({ state: 'failed', key: unavailable(answer.ok ? 500 : answer.status) });
  }

  /**
   * Sends a sheet's change. Saved: the sheet closes, and the list and the record load again.
   * Refused: the sheet stays open with what was typed (P:801) and one line (W41 to W45).
   */
  async function send(key: number, request: Promise<ApiAnswer<unknown>>, refused: (answer: Exclude<ApiAnswer<unknown>, { ok: true }>) => string, saved?: (data: unknown) => void) {
    setBusy(true);
    setSheetError('');
    const answer = await request;
    // Closed while the server answered: the answer changes nothing on screen but the data.
    if (counter.current !== key) {
      if (answer.ok) refresh();
      return;
    }
    setBusy(false);
    if (answer.ok) {
      afterSave.current = true;
      removedFrom.current = '';
      close();
      if (saved) saved(answer.data);
      else refresh();
      return;
    }
    if (answer.status === 401) return signedOut();
    // WORKER's 403: the worker was suspended meanwhile, and the page shows W36.
    if (answer.status === 403) {
      close();
      void load();
      return;
    }
    // SHARED answers 404 for a share that stopped, or a worker no longer verified (DB1, DB22).
    if (answer.status === 404 && sheet?.kind !== 'add') return gone();
    setSheetError(refused(answer) || props.eSave);
  }

  /** The sheet's patient has gone from the list (DB22): the sheet closes, and the list comes back without them. */
  function gone() {
    afterSave.current = true;
    removedFrom.current = '';
    close();
    refresh();
  }

  /** A note's Remove (MC20): the confirmation sheet, for that note as its row shows it now. */
  function openRemove(item: Removal) {
    setRemoval(item);
    openSheet('remove', {});
  }

  /**
   * The Remove sheet's Remove (MC20): the health worker takes back their own note, with no PIN.
   * Taken back, or gone already (409), or the share stopped (SHARED's 404): the note leaves the
   * record at once, so the sheet's opener has gone when the sheet does and focus goes to "Add a
   * note" (fallbackFocus), and the list and the record reload. A sheet closed before the answer
   * came has given focus back to the note's Remove, which goes now: "Add a note" takes it once the
   * record has reloaded, if it is still lost then (removedFrom). A 403 is send()'s (W36 after the
   * reload). Anything else keeps the sheet open with W2: nothing was typed, so W1 doesn't fit.
   */
  async function confirmRemove(key: number, patient: string, note: string) {
    setBusy(true);
    setSheetError('');
    const answer = await api('POST', `/worker/patients/${patient}/notes/${note}/retract`, {});
    // Closed while the server answered: the answer changes nothing on screen but the data.
    if (counter.current !== key) {
      if (answer.ok) refresh();
      return;
    }
    setBusy(false);
    if (answer.ok || answer.status === 404 || answer.status === 409) {
      setDetail((d) => (d?.id === patient && d.record ? { ...d, record: { ...d.record, consultations: d.record.consultations.filter((c) => c.id !== note) } } : d));
      afterSave.current = true;
      removedFrom.current = patient;
      close();
      refresh();
      return;
    }
    if (answer.status === 401) return signedOut();
    if (answer.status === 403) {
      close();
      void load();
      return;
    }
    setSheetError(props.eMark);
  }

  /** W20's line (W45), as the account page words it: eLocked1 for one minute, both filled (its Filipino has {minutes}). */
  function locked(retryAfter: number | undefined): string {
    const minutes = lockedMinutes(retryAfter);
    return fill(minutes === 1 ? props.eLocked1 : props.eLocked, { minutes: String(minutes) });
  }

  /** W5's line (W42) for a field the API found too long, with that field's limit. */
  const tooLong = (limits: Readonly<Record<string, number>>) => (answer: Exclude<ApiAnswer<unknown>, { ok: true }>) => {
    const fields = answer.status === 422 ? answer.error.fields ?? {} : {};
    const field = Object.keys(limits).find((name) => fields[name] === 'too_long');
    return field ? fill(props.eTooLong, { max: String(limits[field]) }) : '';
  };

  /** A patient's code, typed or scanned: W44 for one that is wrong, expired, used or malformed alike; W45 when locked (P:768). */
  function redeem(key: number, code: string) {
    return send(
      key,
      api('POST', '/worker/patients', { patient_code: code }),
      (answer) => (answer.status === 404 || answer.status === 422 ? props.eCodeInvalid : answer.status === 429 ? locked(answer.retryAfter) : ''),
      (data) => {
        // The new patient's record opens (DB5); on a phone it replaces the list, from the top.
        const id = (data as { patient_id?: string } | null)?.patient_id;
        void load();
        if (id) pick(id);
      },
    );
  }

  function save() {
    if (!sheet || busy) return;
    const v = (name: string) => (form[name] ?? '').trim();
    if (sheet.kind === 'add') {
      if (!v('code')) return setSheetError(t.eScan);
      return void redeem(sheet.key, v('code'));
    }
    // Only ever the patient the sheet was opened for (G2-6). Refused, never redirected: once they've
    // left the list, nothing is sent, and the sheet closes as SHARED's 404 closes it.
    const patient = sheet.patient;
    if (!patient) return close();
    if (!list?.patients.some((p) => p.id === patient.id)) return gone();
    const path = `/worker/patients/${patient.id}`;
    if (sheet.kind === 'remove') return removal ? void confirmRemove(sheet.key, patient.id, removal.noteId) : close();
    if (sheet.kind === 'note') {
      if (!v('notes')) return setSheetError(t.eNote);
      const body = { notes: v('notes'), ...(v('next') ? { next_visit_on: v('next') } : {}) };
      return void send(sheet.key, api('POST', `${path}/notes`, body), tooLong(LIMITS.workerNote));
    }
    if (sheet.kind === 'stage') {
      const stage = form.stage;
      // Nothing chosen, or the stage it was: nothing to send.
      if (!stage || stage === (detail?.id === patient.id ? detail.record?.stage : undefined)) return close();
      return void send(sheet.key, api('POST', `${path}/stage`, { stage }), () => '');
    }
    if (sheet.kind === 'follow') {
      if (!v('agreed')) return setSheetError(t.eFollow);
      return void send(sheet.key, api('POST', `${path}/check-ins`, { how: v('how') || 'call', agreed: v('agreed') }), tooLong(LIMITS.checkIn));
    }
    if (sheet.kind === 'answer') {
      if (!v('answer')) return setSheetError(t.eAns);
      // W43: someone answered it first (409); the sheet keeps what was typed.
      return void send(sheet.key, api('POST', `${path}/questions/${form.qid}/answer`, { answer: v('answer') }), (answer) => (answer.status === 409 ? t.eAnswered : tooLong(LIMITS.answer)(answer)));
    }
  }

  useEffect(() => {
    const query = matchMedia(WIDE);
    setWide(query.matches);
    const onChange = () => setWide(query.matches);
    query.addEventListener('change', onChange);
    void load();
    // Back to a page the browser kept in memory, after a log-out elsewhere: nothing of the last
    // list or record shows while the server is asked again (P:846; T12). Past the idle limit, the
    // page signs out first, and asks nothing (review TB-R18).
    const onShow = (event: PageTransitionEvent) => {
      if (idle.check() || !event.persisted) return;
      session.current += 1;
      counter.current += 1;
      setSheet(null);
      setForm({});
      setRemoval(null);
      setDetail(null);
      setView({ kind: 'loading' });
      void load();
    };
    addEventListener('pageshow', onShow);
    return () => {
      query.removeEventListener('change', onChange);
      removeEventListener('pageshow', onShow);
    };
  }, []);

  const list = view.kind === 'list' ? view.list : null;
  const rows = list ? shown(list.patients, filter) : [];
  const inList = (id: string) => id !== '' && !!list?.patients.some((p) => p.id === id);
  // On a wide screen a record is always open (DR:309): the one chosen, or else the one the screen
  // opened by itself, kept by id while that patient is in the list (G2-6). Only once they've left
  // it does the first row open (DB22).
  if (wide && list && !inList(chosen) && !inList(opened.current)) opened.current = rows[0]?.id ?? '';
  const selected = inList(chosen) ? chosen : wide && inList(opened.current) ? opened.current : '';
  const record = detail?.id === selected ? detail.record : null;
  selectedNow.current = selected;

  // A record for the selected patient: on a pick, on a wide screen's first row, and after a list
  // that came back (a restore from memory clears the record, and may select the same patient).
  useEffect(() => {
    if (selected && detail?.id !== selected) void open(selected);
  }, [selected, view]);

  useEffect(() => {
    const target = moveFocus.current;
    if (!target) return;
    if (target === 'name' && !detail?.record) return;
    moveFocus.current = null;
    (target === 'name' ? nameHeading : heading).current?.focus();
  }, [view.kind, selected, detail?.record]);

  useEffect(() => {
    if (!restore.current || sheet) return;
    restore.current = false;
    const note = removedFrom.current !== '' && removedFrom.current === selected && !!addNote.current?.isConnected;
    removedFrom.current = '';
    const active = document.activeElement;
    if (!active || active === document.body || !active.isConnected) (note ? addNote : selected ? nameHeading : heading).current?.focus();
  }, [sheet, view, detail?.record]);

  const title = (
    <h1 class="c-h1" ref={heading} tabindex={-1}>
      {t.h1}
    </h1>
  );
  const signedInEnd = (
    <>
      {/* The emergency line shows in every signed-in state (P:789). */}
      <p class="c-muted">{safety}</p>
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
      <div class="c-loading c-loading--patients" role="status" aria-label={t.loading}>
        <h1 class="visually-hidden">{t.h1}</h1>
        <span class="tb-skel" />
        <span class="tb-skel" />
        <span class="tb-skel" />
      </div>
    );
  }

  if (view.kind === 'failed') {
    return (
      <div class="c-panel c-narrow" role="alert">
        {title}
        {/* No answer: the connection's line; an answer that is a failure (a 5xx, the kill switch's 503): W30's. */}
        <p class="c-lede">{unavailable(view.status) === 'eOffline' ? t.errText : eUnavailable}</p>
        <button type="button" class="c-cap" onClick={retry}>
          {t.retry}
        </button>
      </div>
    );
  }

  if (view.kind === 'gate') {
    return (
      <div class="c-panel c-narrow c-enter">
        {title}
        <p class="c-lede">{t.gate}</p>
        <a class="c-btn" href={`${accountHref}#login`}>
          {t.login}
        </a>
      </div>
    );
  }

  if (view.kind === 'notAllowed' || !list) {
    return (
      <div class="c-panel c-narrow c-enter">
        {title}
        <p class="c-lede">{t.notAllowed}</p>
        {signedInEnd}
      </div>
    );
  }

  const chipLabel: Record<Filter, string> = { all: t.fAll, check: status.check, feel: t.fFeel, ok: status.ok };

  return (
    <>
    <div class="c-split" data-open={selected && !wide ? '1' : '0'} ref={content}>
      <div class="c-pane">
        <div class="c-stack c-gap-14">
          <div class="c-head c-head--end">
            {title}
            <button type="button" class="c-cap" onClick={() => openSheet('add', { tab: 'mine', code: '' })}>
              {t.addPatient}
            </button>
          </div>
          <div class="c-chips" role="group" aria-label={t.filterAria}>
            {FILTERS.map((key) => (
              <button type="button" class="c-chip" aria-pressed={filter === key ? 'true' : 'false'} onClick={() => setFilter(key)} key={key}>
                {/* The space keeps the name "All 3", not "All3"; a flex box doesn't draw it. */}
                <span>{chipLabel[key]}</span>{' '}
                <span class="c-count">{list.counts[key]}</span>
              </button>
            ))}
          </div>
          {rows.length > 0 ? (
            <ul class="c-list c-plist">
              {rows.map((patient) => {
                const meta = rowMeta(patient, t, labels);
                const reason = whyLine(patient.open, patient.reasons, t, labels);
                return (
                  <li key={patient.id}>
                    <button type="button" class="c-prow" aria-current={patient.id === selected ? 'true' : 'false'} onClick={() => pick(patient.id)}>
                      <span class="c-pname">{patient.display_name}</span>
                      <span class="c-status" data-s={patient.status}>
                        {status[patient.status]}
                      </span>
                      <span class="c-pmeta">
                        {meta.stage && <span>{meta.stage}</span>}
                        <Dots states={patient.days.map(dot)} />
                        <span class="c-count">{meta.week}</span>
                      </span>
                      {reason && <span class="c-pwhy c-pwhy--row">{reason}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p class="c-muted c-body-17">{t.none}</p>
          )}
          <p class="c-muted">{t.key}</p>
          {signedInEnd}
        </div>
      </div>
      <div class="c-detail">
        {selected ? (
          <>
            <button type="button" class="c-back c-only-narrow" onClick={back}>
              <span aria-hidden="true">‹</span>
              {t.h1}
            </button>
            {record ? (
              recordView(record)
            ) : detail?.failed ? (
              <div class="c-panel" role="alert">
                <p class="c-lede">{detail.failed === 'eOffline' ? eOffline : eUnavailable}</p>
                <button type="button" class="c-cap" onClick={() => void open(selected)}>
                  {t.retry}
                </button>
              </div>
            ) : (
              <div class="c-loading c-loading--record" role="status" aria-label={t.loading}>
                <span class="tb-skel" />
                <span class="tb-skel" />
              </div>
            )}
          </>
        ) : (
          rows.length > 0 && <p class="c-lede c-only-wide">{t.choose}</p>
        )}
      </div>
    </div>
    {sheet && sheetView(sheet)}
    </>
  );

  /** The open sheet (DR:147-197). Add a patient's first tab has no Save, and Close for Cancel. */
  function sheetView(open: Sheet) {
    const tab = form.tab === 'scan' ? 'scan' : 'mine';
    const titles: Record<SheetKind, string> = { add: t.addPatient, note: t.noteH, stage: t.changeStage, follow: t.followBtn, answer: t.ansH, remove: t.removeH };
    const mine = open.kind === 'add' && tab === 'mine';
    return (
      <FormSheet
        key={open.key}
        title={titles[open.kind]}
        // The patient the sheet writes to, as plain data, with no label (G2-6).
        description={open.patient?.name || undefined}
        cancelLabel={mine ? t.close : t.cancel}
        saveLabel={mine ? undefined : open.kind === 'add' ? t.add : open.kind === 'remove' ? props.remove : t.save}
        busy={busy}
        error={sheetError.text}
        errorKey={sheetError.n}
        closing={open.closing}
        onSave={save}
        onClose={close}
        onClosed={() => closed(open.key)}
        background={content}
        // A removed note has gone with its Remove: focus goes to "Add a note".
        fallbackFocus={open.kind === 'remove' ? addNote : selected ? nameHeading : heading}
      >
        {open.kind === 'remove' && removal && (
          // MC20: the note as its row shows it, then W81. No fields, so Remove is the one choice.
          <>
            <div class="c-entry">
              {removal.meta && <span class="c-entry-meta">{removal.meta + (removal.by ? `, ${removal.by}` : '')}</span>}
              <span class="c-name c-wrap-any">{removal.title}</span>
              {removal.body && <span class="c-body-17 c-wrap-any">{removal.body}</span>}
            </div>
            <p class="c-body">{t.removeText}</p>
          </>
        )}
        {open.kind === 'add' && (
          <>
            <div class="c-seg c-seg--2" role="group" aria-label={t.addPatient}>
              {(['mine', 'scan'] as const).map((key) => (
                <button
                  type="button"
                  aria-pressed={tab === key ? 'true' : 'false'}
                  onClick={() => {
                    setForm((f) => ({ ...f, tab: key }));
                    setSheetError('');
                    if (key === 'scan') setScanTap((n) => n + 1);
                  }}
                  key={key}
                >
                  {key === 'mine' ? t.tabMine : t.tabScan}
                </button>
              ))}
            </div>
            {tab === 'mine' ? (
              // The code as text (DR:180-183). No QR for patients to scan: My care has no scanner (DB33).
              <div class="c-mycode">
                {myCode.state === 'shown' ? (
                  <>
                    <p class="c-codebig">{myCode.code}</p>
                    <p class="c-muted">{t.codeNote}</p>
                  </>
                ) : myCode.state === 'failed' ? (
                  <p class="c-err" role="alert">
                    {myCode.key === 'eOffline' ? eOffline : eUnavailable}
                  </p>
                ) : (
                  <span class="tb-skel c-skel-code" role="status" aria-label={t.loading} />
                )}
              </div>
            ) : (
              // The camera, started by this tap, and the typed field, always there (DR:186-190; P:841).
              <>
                <Scanner
                  key={scanTap}
                  finder={t.finder}
                  eNotCode={t.eNotCode}
                  eCamera={t.eCamera}
                  onCode={(code) => {
                    setForm((f) => ({ ...f, code }));
                    if (!busy) void redeem(open.key, code);
                  }}
                />
                <Field label={t.orType}>
                  {(attrs) => <input {...attrs} type="text" autocomplete="off" autocapitalize="characters" spellcheck={false} value={form.code} onInput={set('code')} />}
                </Field>
              </>
            )}
          </>
        )}
        {open.kind === 'note' && (
          <>
            <Field label={t.fNotes}>{(attrs) => <textarea {...attrs} value={form.notes} onInput={set('notes')} />}</Field>
            <Field label={t.fNext}>{(attrs) => <input {...attrs} type="date" min={record?.today} value={form.next} onInput={set('next')} />}</Field>
          </>
        )}
        {open.kind === 'stage' && (
          <PickList multiple={false} choices={STAGES.map((stage) => ({ key: stage, label: stages[stage] }))} chosen={form.stage ? [form.stage as (typeof STAGES)[number]] : []} onPick={(stage) => setForm({ stage })} />
        )}
        {open.kind === 'follow' && (
          <>
            <Field label={t.fHow}>
              {(attrs) => (
                <select {...attrs} value={form.how} onChange={set('how')}>
                  {HOWS.map((key) => (
                    <option value={key} key={key}>
                      {how[key]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={t.fFollowNote}>{(attrs) => <textarea {...attrs} value={form.agreed} onInput={set('agreed')} />}</Field>
          </>
        )}
        {open.kind === 'answer' && (
          <>
            <p class="c-ansq">{form.q}</p>
            <Field label={t.fAns}>{(attrs) => <textarea {...attrs} value={form.answer} onInput={set('answer')} />}</Field>
          </>
        )}
      </FormSheet>
    );
  }

  /** The record (DR:94-139): its header, the stage and 14-day cards, then the groups. */
  function recordView(record: PatientRecord) {
    const reason = whyLine(record.open, record.reasons, t, labels);
    const follow = lastFollow(record, t, labels, lang);
    const index = record.stage ? STAGES.indexOf(record.stage as (typeof STAGES)[number]) : -1;
    const stageLabel = record.stage ? stages[record.stage as keyof typeof stages] ?? record.stage : '';
    const s = record.summary;
    const adh = s.counted ? fill(t.adh14, { n: String(s.full), m: String(s.counted), x: String(s.missed) }) : t.adhNone;
    // With no stage yet, no step text, label or bar (phase C's D3).
    const progress = index >= 0 && record.stage !== 'done' ? record.progress : null;
    return (
      <>
        <div class="c-rhead">
          <h2 class="c-h1 c-wrap-any" ref={nameHeading} tabindex={-1}>
            {record.display_name}
          </h2>
          <span class="c-status" data-s={record.status}>
            {status[record.status]}
          </span>
          {record.updated_at && <p class="c-muted">{fill(t.updated, { d: fmtDate(manilaDate(record.updated_at), lang) })}</p>}
          {reason && <p class="c-pwhy c-pwhy--lg">{reason}</p>}
          {follow && <p class="c-muted c-wrap-any">{follow}</p>}
          <button type="button" class="c-cap" onClick={() => openSheet('follow', { how: 'call', agreed: '' })}>
            {t.followBtn}
          </button>
        </div>
        <div class="c-grid2">
          <section class="c-card" aria-labelledby="stage-h">
            <div class="c-head">
              <h3 id="stage-h" class="c-h2">
                {t.stageH}
              </h3>
              {index >= 0 && <span class="c-muted">{fill(t.stepOf, { n: String(index + 1) })}</span>}
            </div>
            <div class="c-strip" role="img" aria-label={index >= 0 ? `${fill(t.stepOf, { n: String(index + 1) })}: ${stageLabel}` : t.stageH}>
              {stripSteps(index, STAGES.length).map((step, n) => (
                <Fragment key={STAGES[n]}>
                  {n > 0 && <span class="l" data-on={step.line ? '1' : '0'} />}
                  <span class="s" data-state={step.state}>
                    {n + 1}
                  </span>
                </Fragment>
              ))}
            </div>
            {stageLabel && <p class="c-stage-name">{stageLabel}</p>}
            {progress && (
              <div class="c-titles c-gap-6">
                <Bar pct={progress.pct} />
                <span class="c-muted">{fill(t.dayOf, { d: String(progress.day), t: String(progress.total) })}</span>
              </div>
            )}
            <button type="button" class="c-cap c-start c-end" onClick={() => openSheet('stage', { stage: record.stage ?? '' })}>
              {t.changeStage}
            </button>
          </section>
          <section class="c-card c-card--start" aria-labelledby="adh-h">
            <h3 id="adh-h" class="c-h2">
              {t.adhH}
            </h3>
            <Dots states={record.days.map(dot)} label={adh} />
            <p class="c-body-17">{adh}</p>
            <p class="c-muted">{record.today_doses === 'none' ? t.todayNone : record.today_doses === 'done' ? t.todayDone : t.todayOpen}</p>
          </section>
        </div>
        {groups(record, t, labels, lang).map((group) => (
          <section class="c-stack c-gap-12" key={group.title}>
            <h3 class="c-h2">{group.title}</h3>
            {group.items.length > 0 ? (
              <ul class="c-list">
                {group.items.map((item, i) => (
                  // A note by its id: a removed one takes its row, and its Remove, with it.
                  <li key={item.noteId ?? i}>
                    <div class="c-row c-row--top">
                      <div class="c-entry">
                        {item.meta && (
                          // Who added it joins the line (MC37), outside the part a note's Remove is described by.
                          <span class="c-entry-meta">
                            <span id={item.noteId ? `note-${item.noteId}-meta` : undefined}>{item.meta}</span>
                            {item.by && `, ${item.by}`}
                          </span>
                        )}
                        <span class="c-name c-wrap-any" id={item.questionId ? `q-${item.questionId}` : item.noteId ? `note-${item.noteId}-title` : undefined}>
                          {item.title}
                        </span>
                        {item.body && <span class="c-body-17 c-wrap-any">{item.body}</span>}
                      </div>
                      {item.questionId && (
                        // Which question each Answer is for, read with it (DR:130's act).
                        <button type="button" class="c-link" aria-describedby={`q-${item.questionId}`} onClick={() => openSheet('answer', { qid: item.questionId!, q: item.title, answer: '' })}>
                          {t.ansBtn}
                        </button>
                      )}
                      {item.noteId && (
                        // Only on the health worker's own note (T15), described by its date line and title.
                        <button type="button" class="c-link" aria-describedby={`note-${item.noteId}-meta note-${item.noteId}-title`} onClick={() => openRemove(item as Removal)}>
                          {props.remove}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p class="c-muted c-body-17">{t.empty}</p>
            )}
          </section>
        ))}
        <button type="button" class="c-btn c-btn-sm c-start" ref={addNote} onClick={() => openSheet('note', { notes: '', next: '' })}>
          {t.noteH}
        </button>
      </>
    );
  }
}
