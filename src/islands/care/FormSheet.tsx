// My care's form sheet (MY-CARE-PLAN 6.2; D1: care-only, so the public bundle's BottomSheet in
// src/ui/controls.tsx stays as it is). The design is design/v8/tbph-sheet.js and theme.css's
// .tb-sheet-* (MyCare.dc.html:247-290): a bottom sheet on phones, a centred card from 45em (720px).
// Its head is Cancel, the title and Save, in a <form novalidate>. Styles are in src/styles/care.css.
//
// The behaviour is BottomSheet's, which the site's reviews settled:
// - the drag follows one finger and decides on release by src/lib/sheet.ts, unchanged: where the
//   drag would come to rest, past 90px, closes it (N7, P:1220), and there is no upward stretch;
// - Escape, a scrim tap and the system Back gesture (CloseWatcher) close it, once;
// - focus goes to the title, Tab stays inside, and focus goes back to the opener on close;
// - the page behind is inert and doesn't scroll.
// The parent owns what was typed, the busy state and the one error line, so a failed save keeps
// the sheet open with everything in it (P:801). The parent gives each opening a new `key` (P:805).
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { closesOnRelease, releaseVelocity, type Sample } from '../../lib/sheet.ts';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** From 45em the sheet is a centred card, with no drag (care.css). */
const wide = () => typeof matchMedia === 'function' && matchMedia('(min-width: 45em)').matches;

/** The sheet's offset on screen now, mid-slide too: a grab starts from it, not from a jump. */
function offsetY(el: HTMLElement): number {
  const transform = getComputedStyle(el).transform;
  return transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m42 : 0;
}

/** The title's id: one sheet shows at a time. */
export const SHEET_TITLE_ID = 'care-sheet-title';
/** The description's id, read with the title: the page behind is inert, so it must be in the sheet. */
const SHEET_DESCRIPTION_ID = 'care-sheet-description';

// The control last clicked or tapped, noted before its own handler runs. Safari doesn't focus a
// button it clicks, and iOS doesn't on a tap, so there the focused element can't say what opened a
// sheet, and focus had nowhere to go back to (phase F's WebKit tests, G1).
let pressed: { el: Element | null; at: number } = { el: null, at: 0 };
if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (event) => {
      const el = event.target instanceof Element ? event.target.closest('button, a[href], input, select, textarea, [tabindex]') : null;
      pressed = { el, at: performance.now() };
    },
    true,
  );
}

/** What opened a sheet: the control pressed a moment ago, or else what has focus. Where a click
    doesn't move focus, the focus may still be on something earlier, such as a heading. */
function openerNow(): Element | null {
  const recent = pressed.el?.isConnected && performance.now() - pressed.at < 1000;
  return recent ? pressed.el : document.activeElement;
}

export interface FormSheetProps {
  title: string;
  /** Data the sheet is about, such as the patient a health worker's sheet writes to (G2-6): its body's first line, read with the title. */
  description?: string;
  cancelLabel: string;
  /** Save's label. A sheet without one has no Save (the design's sheetHasSave). */
  saveLabel?: string;
  /** The server is answering: Save does nothing until it has. */
  busy?: boolean;
  /** The sheet's one error line, read out when it appears. Empty for none. */
  error?: string;
  /** A new number for each failed try, so the same error shown again is read out again
      (audit B3, as CheckFlow does). */
  errorKey?: number;
  /** The parent has asked it to close: it slides out, then calls onClosed. */
  closing: boolean;
  onSave?: () => void;
  /** Cancel, Escape, the scrim, Back or a swipe. The sheet is already sliding out: the parent
      sets `closing`, and drops whatever answer a save in flight brings. */
  onClose: () => void;
  /** The sheet is gone from the screen: the parent unmounts it. */
  onClosed: () => void;
  /** The island's content next to the sheet, made inert while it's open. */
  background: RefObject<HTMLElement | null>;
  /** Where focus goes on close when the opener has gone (a save that redraws the list). */
  fallbackFocus?: RefObject<HTMLElement | null>;
  children: ComponentChildren;
}

export function FormSheet(props: FormSheetProps) {
  const [shown, setShown] = useState(reduced());
  const root = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  // What opened the sheet: focus goes back there.
  const opener = useRef<Element | null>(typeof document === 'undefined' ? null : openerNow());
  const asked = useRef(false);
  const startY = useRef<number | null>(null);
  const touchId = useRef<number | null>(null); // the one finger the sheet follows (B30)
  const drag = useRef(0);
  const from = useRef(0);
  const samples = useRef<Sample[]>([]);
  // The latest callbacks, for listeners added once.
  const latest = useRef(props);
  latest.current = props;

  // Open, in the same task as the render: lock scroll, make the rest inert, and listen for Escape
  // and the system Back gesture. A passive effect runs only after the next paint (Preact 11), and
  // an Escape pressed before then was lost (D12's keyboard test, in about half its runs). This
  // cleanup runs as the sheet unmounts, so the page behind is back before focus goes to it (below).
  useLayoutEffect(() => {
    const others = [...document.querySelectorAll('.site-header, .site-footer, .tb-banner'), props.background.current].filter(
      (el): el is HTMLElement => el instanceof HTMLElement,
    );
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    for (const el of others) el.inert = true;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    document.addEventListener('keydown', onEscape);
    const Watcher = (window as unknown as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void } }).CloseWatcher;
    const watcher = Watcher ? new Watcher() : null;
    if (watcher) watcher.onclose = dismiss;
    return () => {
      watcher?.destroy();
      document.removeEventListener('keydown', onEscape);
      document.body.style.overflow = overflow;
      for (const el of others) el.inert = false;
    };
  }, []);

  // After the first paint, so the slide has somewhere to start from: slide in, focus the title.
  // On close, once the redraw is done, focus goes back to the opener, or the fallback if it's gone.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      // A sheet already closing (an Escape pressed at once) neither slides in nor takes focus.
      if (asked.current) return;
      setShown(true);
      // Focus starts at the title, unless the person is already in the sheet: a Tab pressed
      // before this frame would otherwise lose its field mid-word (found by D12's keyboard test).
      if (!sheet.current?.contains(document.activeElement)) head.current?.focus();
    });
    return () => {
      cancelAnimationFrame(id);
      const back = opener.current;
      if (back instanceof HTMLElement && back !== document.body && back.isConnected) back.focus();
      else latest.current.fallbackFocus?.current?.focus();
    };
  }, []);

  // Close: slide out, then tell the parent to unmount. A drag in progress lets go first, so the
  // sheet slides out from where it is (review C6, sheet-1), as BottomSheet does.
  useEffect(() => {
    if (!props.closing) return;
    asked.current = true;
    startY.current = null;
    touchId.current = null;
    settle();
    if (reduced()) {
      props.onClosed();
      return;
    }
    const id = setTimeout(() => latest.current.onClosed(), wide() ? 170 : 290);
    return () => clearTimeout(id);
  }, [props.closing]);

  /**
   * One close however it's asked for: Escape and a CloseWatcher can both fire for one key. The
   * slide-out starts at once, from wherever a drag left the sheet (B30): the class goes on in the
   * same frame as the drag's transform comes off, not at the parent's next render.
   */
  function dismiss() {
    if (asked.current) return;
    asked.current = true;
    startY.current = null;
    touchId.current = null;
    root.current?.classList.remove('is-shown');
    root.current?.classList.add('is-closing');
    settle();
    latest.current.onClose();
  }

  // The error line: in view when it appears, even at the end of a long list (audit B3).
  useLayoutEffect(() => {
    if (props.error) alert.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [props.error, props.errorKey]);

  /** Tab stays in the sheet. The title takes focus on open but is no Tab stop (review C6, sheet-trap-1). */
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Tab' || !sheet.current) return;
    const tabbable = [...sheet.current.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href]')].filter(
      (el) => !(el as HTMLButtonElement).disabled && el.offsetParent !== null && el.tabIndex >= 0,
    );
    const first = tabbable[0];
    const last = tabbable[tabbable.length - 1];
    if (!first) return;
    const at = document.activeElement;
    const inside = !!at && tabbable.includes(at as HTMLElement);
    if (event.shiftKey && (at === first || !inside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (at === last || !inside)) {
      event.preventDefault();
      first.focus();
    }
  }

  function onSubmit(event: Event) {
    event.preventDefault();
    if (!props.busy && !props.closing) props.onSave?.();
  }

  /** Follows the finger: the transform on the element itself (CSSOM, which the CSP allows). */
  function follow(y: number) {
    const el = sheet.current;
    if (!el) return;
    drag.current = y;
    el.classList.add('is-dragging');
    el.style.transform = `translateY(${y}px)`;
  }

  /** Lets go: back to the classes' transform, which the transition takes from where the drag was. */
  function settle() {
    drag.current = 0;
    samples.current = [];
    const el = sheet.current;
    if (!el) return;
    el.classList.remove('is-dragging');
    el.style.transform = '';
  }

  // The finger the sheet follows, if it's among these touches.
  const ours = (list: TouchList) => [...list].find((t) => t.identifier === touchId.current);

  function onTouchStart(event: TouchEvent) {
    // A second finger, a sheet on its way out, the centred card, or a press on Cancel or Save: ignored.
    if (touchId.current !== null || props.closing || asked.current || wide()) return;
    if (event.target instanceof Element && event.target.closest('button')) return;
    const touch = event.changedTouches[0];
    touchId.current = touch.identifier;
    startY.current = touch.clientY;
    from.current = sheet.current ? Math.max(0, offsetY(sheet.current)) : 0;
    samples.current = [{ y: touch.clientY, t: event.timeStamp }];
  }

  function onTouchMove(event: TouchEvent) {
    const touch = ours(event.touches);
    if (!touch || startY.current === null || asked.current) return;
    follow(Math.max(0, from.current + touch.clientY - startY.current));
    samples.current.push({ y: touch.clientY, t: event.timeStamp });
    if (samples.current.length > 12) samples.current.shift();
  }

  function onTouchEnd(event: TouchEvent) {
    if (!ours(event.changedTouches)) return;
    // The finger's own travel decides, so a grab mid-slide that lets go at once reopens it.
    if (closesOnRelease(drag.current - from.current, releaseVelocity(samples.current, event.timeStamp))) {
      dismiss();
      return;
    }
    startY.current = null;
    touchId.current = null;
    settle();
  }

  // The system took the touch (a scroll, a gesture, a call): back to rest, never a close.
  function onTouchCancel(event: TouchEvent) {
    if (!ours(event.changedTouches)) return;
    startY.current = null;
    touchId.current = null;
    settle();
  }

  const state = props.closing ? ' is-closing' : shown ? ' is-shown' : '';
  return (
    <div ref={root} class={`tb-sheet-root${state}`}>
      <div class="tb-scrim" aria-hidden="true" onClick={dismiss} />
      <div ref={sheet} class="tb-sheet" role="dialog" aria-modal="true" aria-labelledby={SHEET_TITLE_ID} aria-describedby={props.description ? SHEET_DESCRIPTION_ID : undefined} onKeyDown={onKeyDown}>
        <form class="tb-sheet-form" noValidate aria-busy={props.busy ? 'true' : undefined} onSubmit={onSubmit}>
          <div class="tb-sheet-head" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchCancel}>
            <button type="button" class="tb-sheet-act" onClick={dismiss}>
              {props.cancelLabel}
            </button>
            <h2 id={SHEET_TITLE_ID} ref={head} class="tb-sheet-title" tabindex={-1}>
              {props.title}
            </h2>
            {props.saveLabel ? (
              <button type="submit" class="tb-sheet-act" data-primary aria-disabled={props.busy ? 'true' : undefined}>
                {props.saveLabel}
              </button>
            ) : (
              <span />
            )}
          </div>
          <div class="tb-sheet-body">
            {props.description && (
              <p id={SHEET_DESCRIPTION_ID} class="c-muted c-wrap-any">
                {props.description}
              </p>
            )}
            {props.children}
            {props.error ? (
              <p class="c-err" role="alert" key={props.errorKey} ref={alert}>
                {props.error}
              </p>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}

/** One choice in a list. */
export interface Choice<K extends string> {
  key: K;
  label: string;
}

/**
 * A sheet's list of choices (MyCare.dc.html:257-278): one of several (radios, with a tick) or
 * any of several (checkboxes, each with a box, P:808). Rows are buttons, as the design has them.
 * The radios behave as a radio group does (review C6, picklist-keys-1): one Tab stop, on the
 * chosen row or the first, and the arrow keys move to the next or previous row and choose it.
 */
export function PickList<K extends string>(props: { multiple: boolean; choices: readonly Choice<K>[]; chosen: readonly K[]; onPick: (key: K) => void }) {
  const list = useRef<HTMLUListElement>(null);
  const stop = props.multiple ? -1 : Math.max(0, props.choices.findIndex((choice) => props.chosen.includes(choice.key)));

  function onKeyDown(event: KeyboardEvent, index: number) {
    if (props.multiple) return;
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + props.choices.length) % props.choices.length;
    props.onPick(props.choices[next].key);
    list.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  }

  return (
    <ul ref={list} class="c-list" role={props.multiple ? 'group' : 'radiogroup'} aria-labelledby={SHEET_TITLE_ID}>
      {props.choices.map((choice, index) => {
        const on = props.chosen.includes(choice.key);
        return (
          <li role="none" key={choice.key}>
            <button
              type="button"
              role={props.multiple ? 'checkbox' : 'radio'}
              aria-checked={on ? 'true' : 'false'}
              class="c-row c-opt"
              tabindex={props.multiple ? undefined : index === stop ? 0 : -1}
              onClick={() => props.onPick(choice.key)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {props.multiple && (
                <span aria-hidden="true" class="c-pickbox" data-on={on ? '1' : '0'}>
                  {on ? '✓' : ''}
                </span>
              )}
              <span class="c-opt-label">{choice.label}</span>
              <span aria-hidden="true" class="c-tick">
                {!props.multiple && on ? '✓' : ''}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** A labelled field in a sheet (MyCare.dc.html:265-271): the label above, then the input. */
export function Field(props: { label: string; invalid?: boolean; children: (attrs: { class: string; 'aria-invalid'?: 'true' }) => ComponentChildren }) {
  return (
    <label class="c-fieldset">
      <span class="c-label">{props.label}</span>
      {props.children({ class: 'c-field', 'aria-invalid': props.invalid ? 'true' : undefined })}
    </label>
  );
}
