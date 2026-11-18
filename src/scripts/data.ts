// The Data page: "Back to top", the "TB in numbers" topic picker (segmented from 720px, a
// select below) and deep links: to a claim (#claim-…), which focuses its row (README:242),
// or to a chart, the numbers or the methods. The charts are laid out again at the phone's
// width once they hydrate, which moves everything below them: the link is applied again
// then, unless the reader has started scrolling (audit B6). That holds for a link followed on
// the page too (step 16): its smooth jump can start before the charts move, and would end where
// the target was.
import { hasRestoredAnchor } from '../lib/anchor.ts';

document.addEventListener('click', (event) => {
  const link = event.target instanceof Element ? event.target.closest('[data-to-top]') : null;
  if (!link) return;
  const top = document.getElementById('top');
  if (!top) return;
  event.preventDefault();
  // To the charts' intro (below the dot story), clear of the sticky header.
  scrollTo({ top: top.getBoundingClientRect().top + scrollY - 80, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  top.focus({ preventScroll: true });
});

const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-topic]')];
const select = document.getElementById('topic') as HTMLSelectElement | null;
const groups = [...document.querySelectorAll<HTMLElement>('[data-group]')];

function showTopic(topic: string) {
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.topic === topic));
  if (select) select.value = topic;
  for (const g of groups) g.hidden = topic !== 'all' && g.dataset.group !== topic;
}

for (const b of buttons) b.addEventListener('click', () => showTopic(b.dataset.topic ?? 'all'));
select?.addEventListener('change', () => showTopic(select.value));

/**
 * Puts the link's target at the top, clear of the header (global.css scroll-padding-top).
 * `behavior`: 'instant' when the page opens on a link; 'auto' for a link followed on the page, so
 * that jump follows the page's scroll-behavior: smooth with motion, at once under reduced motion
 * (V30, step 16). 'instant' there would cut the browser's own smooth jump short.
 */
function toHash(behavior: ScrollBehavior) {
  if (hasRestoredAnchor()) return; // a language switch put the reader back where they were (B45)
  // Ids are lowercase words and dashes; anything else (#%) is ignored, never decoded (B37).
  const id = /^#([a-z0-9-]+)$/.exec(location.hash)?.[1];
  const target = id ? document.getElementById(id) : null;
  if (!target) return;
  const claim = id!.startsWith('claim-');
  if (claim) showTopic('all');
  target.scrollIntoView({ block: 'start', behavior });
  if (claim) target.focus({ preventScroll: true });
}

// Whether to apply the link again when the charts are laid out: from the page's opening, or from
// a link followed on the page, until the reader scrolls, taps, clicks or types (a click on the
// link itself comes before its hashchange). The second time is the same kind of jump as the first.
let following = true;
let jump: ScrollBehavior = 'instant';
for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown']) addEventListener(type, () => (following = false), { passive: true });

addEventListener('hashchange', () => {
  following = true;
  jump = 'auto';
  toHash(jump);
});
document.addEventListener('tbph:charts-ready', () => {
  if (following) toHash(jump);
});
toHash('instant');
