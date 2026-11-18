/* TB PH sheets (design v3).
   A bottom sheet on phones: grabber, swipe down to close, tap outside or Escape to close.
   A centred card from 720px. One sheet at a time. Styles are in theme.css (.tb-sheet-*).
   Markup: .tb-sheet-root > .tb-scrim + .tb-sheet[role=dialog][tabindex=-1] > .tb-sheet-head + .tb-sheet-body
   Usage: var ctl = TBPH_SHEET.open(rootElement, { onClose: fn }); ctl.close(); ctl.destroy();
   Motion: only transform and opacity. The sheet can be picked up at any moment, even while it is still
   arriving, and a flick carries its speed into the exit. Under reduced motion it appears and leaves at once. */
(function () {
  'use strict';
  function mq(q) { return !!(window.matchMedia && window.matchMedia(q).matches); }
  function reduced() { return mq('(prefers-reduced-motion: reduce)'); }
  function wide() { return mq('(min-width: 720px)'); }
  var FOCUS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function open(root, opts) {
    opts = opts || {};
    root.removeAttribute('data-state');   // a sheet opened while the last one is still leaving must not inherit "closing"
    var sheet = root.querySelector('.tb-sheet'), scrim = root.querySelector('.tb-scrim'), head = root.querySelector('.tb-sheet-head');
    var opener = document.activeElement, done = false, drag = null, timer = 0;
    var html = document.documentElement, prevOverflow = html.style.overflow;
    html.style.overflow = 'hidden';

    function destroy() {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      if (scrim) scrim.removeEventListener('click', close);
      if (head) { head.removeEventListener('pointerdown', down); head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up); }
      html.style.overflow = prevOverflow;
      if (opener && opener.focus && document.contains(opener)) { try { opener.focus({ preventScroll: true }); } catch (e) {} }
    }
    function finish() { if (done) return; done = true; destroy(); if (opts.onClose) opts.onClose(); }
    function close() {
      if (done || root.getAttribute('data-state') === 'closing') return;
      root.setAttribute('data-state', 'closing');
      sheet.style.transform = ''; sheet.style.transition = '';
      if (reduced()) return finish();
      timer = setTimeout(finish, wide() ? 170 : 290);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = sheet.querySelectorAll(FOCUS);
      if (!f.length) { e.preventDefault(); return; }
      var first = f[0], last = f[f.length - 1], a = document.activeElement;
      if (e.shiftKey && (a === first || a === sheet)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
      else if (!sheet.contains(a)) { e.preventDefault(); first.focus(); }
    }

    // Where the sheet is on screen right now (not where it is heading), so a grab never jumps.
    function offset() {
      var t = getComputedStyle(sheet).transform;
      if (!t || t === 'none') return 0;
      var m = t.match(/matrix\(([^)]+)\)/);
      return m ? parseFloat(m[1].split(',')[5]) || 0 : 0;
    }
    function down(e) {
      if (drag || done || wide() || root.getAttribute('data-state') === 'closing') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest && e.target.closest('button, a, input, select, textarea')) return;
      var start = offset();
      drag = { id: e.pointerId, y0: e.clientY, start: start, dy: start, h: sheet.offsetHeight || 1, pts: [{ t: e.timeStamp, y: e.clientY }] };
      sheet.setAttribute('data-dragging', '');
      sheet.style.transition = '';
      sheet.style.transform = 'translateY(' + start + 'px)';
      scrim.style.transition = 'none';
      try { head.setPointerCapture(e.pointerId); } catch (x) {}
    }
    function move(e) {
      if (!drag || e.pointerId !== drag.id) return;   // a second finger never moves the sheet
      var dy = drag.start + (e.clientY - drag.y0);
      if (dy < 0) { var o = -dy; dy = -((o * 90 * 0.55) / (90 + 0.55 * o)); }   // soft resistance upward
      drag.dy = dy;
      sheet.style.transform = 'translateY(' + dy + 'px)';
      scrim.style.opacity = String(Math.max(0, Math.min(1, 1 - Math.max(0, dy) / drag.h)));
      drag.pts.push({ t: e.timeStamp, y: e.clientY });
      if (drag.pts.length > 6) drag.pts.shift();
    }
    function up(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag; drag = null;
      var a = d.pts[0], b = d.pts[d.pts.length - 1];
      var v = b.t > a.t ? (b.y - a.y) / (b.t - a.t) : 0;   // px per ms; down is positive
      sheet.removeAttribute('data-dragging');
      scrim.style.transition = '';
      scrim.style.opacity = '';
      // A flick is enough. A slow drag closes past 40% of the height unless it is heading back up.
      if (v > 0.45 || (d.dy > d.h * 0.4 && v > -0.1)) {
        var rest = Math.max(0, d.h - d.dy);
        var ms = reduced() ? 0 : Math.round(Math.max(140, Math.min(300, v > 0.2 ? rest / v : 280)));
        root.setAttribute('data-state', 'closing');
        sheet.style.transition = ms ? 'transform ' + ms + 'ms cubic-bezier(0.32, 0.72, 0, 1)' : 'none';
        sheet.style.transform = 'translateY(100%)';
        clearTimeout(timer);
        timer = setTimeout(finish, ms + 20);
      } else {
        sheet.style.transform = '';   // settles back with the sheet curve from theme.css
      }
    }

    document.addEventListener('keydown', onKey, true);
    if (scrim) scrim.addEventListener('click', close);
    if (head) { head.addEventListener('pointerdown', down); head.addEventListener('pointermove', move); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up); }
    // Focus the dialog itself, so the title is announced and the keyboard doesn't jump up unasked.
    setTimeout(function () { if (done) return; var t = sheet.querySelector('[data-autofocus]') || sheet; try { t.focus({ preventScroll: true }); } catch (x) {} }, 40);
    return { close: close, destroy: function () { if (!done) { done = true; destroy(); } } };
  }
  window.TBPH_SHEET = { open: open };
})();
