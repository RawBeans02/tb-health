// The idle check that My care, My patients and the account page share (src/lib/care/idle.ts;
// MY-CARE-PLAN T12; review TB-R18). The page says when its signed-in load has landed, and for which
// role; from then on, each answer that shows a live session (refreshes() in src/lib/care/idle.ts)
// moves the time on. Once the role's limit has passed since the last such answer, `clear` runs: the
// page's own signed-out state, as on a 401. The check runs
// on a timer set for that moment, when the page comes back into view, when it takes focus, and
// first in the page's pageshow handler (check()). None of them sends a request. Only once the check
// has left the page signed in may a return ask the server: My care's, on a new Manila day (G2-10).
// A return on the same day still asks nothing.
import { useEffect, useRef, useState } from 'preact/hooks';
import { watchAnswers } from '../../lib/care/api.ts';
import { clearsAt, refreshes, timerFor, type Role } from '../../lib/care/idle.ts';

export interface Idle {
  /**
   * The page's signed-in load has landed, for `role`: the idle limit counts from the API's last
   * answer that shows a live session. `startedAt`: the page saw the session start then (a log-in or sign-up on this page),
   * so the absolute limit counts from it too, until the page signs out.
   */
  signedIn(role: Role, startedAt?: number): void;
  /** Signed out (Log out, a 401): nothing is left to clear. */
  signedOut(): void;
  /**
   * Clears the page if the limit has passed, and says whether the limit has cleared it, now or
   * before (until the next signed-in load): then the caller asks the server nothing either, even on
   * a restore from memory. Asks the server nothing itself.
   */
  check(): boolean;
}

/**
 * `clear` shows the page's signed-out state. `onVisible` runs when the page comes back into view
 * and the check has left it signed in: My care's QR code is renewed then, never while out of view.
 * `onFocus` runs when the window takes focus and the check has left it signed in, apart from
 * `onVisible`, so a focus alone renews no code (G2-10).
 */
export function useIdle(clear: () => void, onVisible?: () => void, onFocus?: () => void): Idle {
  const latest = useRef({ clear, onVisible, onFocus });
  latest.current = { clear, onVisible, onFocus };
  const [idle] = useState(() => {
    let role: Role | null = null;
    let answeredAt = 0;
    let startedAt: number | null = null;
    // Cleared by the limit, until the next signed-in load: a restore or a return into view that
    // follows asks nothing, whichever of their events comes first.
    let cleared = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      if (role) timer = setTimeout(check, timerFor(clearsAt(role, answeredAt, startedAt), Date.now()));
    };
    function signOut() {
      role = null;
      startedAt = null;
      clearTimeout(timer);
    }
    function check(): boolean {
      if (cleared) return true;
      if (!role) return false;
      // Not yet: the timer again, in case the clock moved (a phone asleep, a time change).
      if (Date.now() < clearsAt(role, answeredAt, startedAt)) {
        arm();
        return false;
      }
      signOut();
      cleared = true;
      latest.current.clear();
      return true;
    }
    return {
      answered() {
        answeredAt = Date.now();
        arm();
      },
      signedIn(who: Role, start?: number) {
        role = who;
        cleared = false;
        // A later load of the same page doesn't know the start: the one it saw stays.
        if (start !== undefined) startedAt = start;
        arm();
      },
      signedOut: signOut,
      check,
    };
  });

  useEffect(() => {
    const stop = watchAnswers(({ method, path, status }) => {
      if (refreshes(method, path, status)) idle.answered();
    });
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !idle.check()) latest.current.onVisible?.();
    };
    const onFocus = () => {
      if (!idle.check()) latest.current.onFocus?.();
    };
    document.addEventListener('visibilitychange', onVisibility);
    addEventListener('focus', onFocus);
    return () => {
      stop();
      idle.signedOut();
      document.removeEventListener('visibilitychange', onVisibility);
      removeEventListener('focus', onFocus);
    };
  }, []);

  return idle;
}
