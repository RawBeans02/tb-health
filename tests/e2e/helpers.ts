import type { Page } from '@playwright/test';

/** Everything outside <main> that a language switch changes, normalised for comparison. */
export function chromeSnapshot(page: Page) {
  return page.evaluate(() => {
    const walk = (el: Element): string => {
      const attrs = [...el.attributes]
        .map((a) => `${a.name}=${a.value}`)
        .sort()
        .join(' ');
      const kids = [...el.childNodes]
        .map((node) => (node.nodeType === Node.TEXT_NODE ? (node.textContent ?? '').trim() : node instanceof Element ? walk(node) : ''))
        .filter(Boolean)
        .join('');
      return `<${el.localName} ${attrs}>${kids}</${el.localName}>`;
    };
    return {
      lang: document.documentElement.lang,
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.getAttribute('content'),
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
      alternates: [...document.querySelectorAll('link[rel="alternate"]')].map((l) => `${l.getAttribute('hreflang')} ${l.getAttribute('href')}`),
      header: walk(document.querySelector('.site-header')!),
      footer: walk(document.querySelector('.site-footer')!),
    };
  });
}

/**
 * Waits until the page has stopped scrolling: scrollX and scrollY the same over five frames.
 * Since step 16 in-page jumps scroll smoothly where motion is allowed (V30), so a test that reads
 * a position, or puts the mouse on something, right after a scroll waits for it to settle first.
 */
export function scrollSettled(page: Page) {
  return page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let last = '';
        let same = 0;
        const tick = () => {
          const now = `${scrollX},${scrollY}`;
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 5) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
}

/**
 * The widths the designer measured the tab bar and header at (HANDOFF.md, "18 Nov 2026"), from a
 * 320px phone to a 1440px desktop, either side of the nav breakpoints.
 */
export const BAR_WIDTHS = [320, 330, 351, 352, 360, 390, 430, 568, 768, 1139, 1239, 1240, 1279, 1280, 1440];

/**
 * What's wrong with the phone tab bar at the window's width, or with the header row once the full
 * nav shows (design v3; HANDOFF.md, "18 Nov 2026"): a tab under 44px wide, a label broken in the
 * middle of a word or spilling out of its tab, the bar's row wider than its room, a header item
 * past the row's margin, or the page scrolling sideways. Empty when all is well.
 */
export function barProblems(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) problems.push(`the page scrolls sideways: ${root.scrollWidth} > ${root.clientWidth}`);
    const bar = document.querySelector<HTMLElement>('.tab-bar');
    if (bar && bar.getClientRects().length) {
      const row = bar.querySelector('ul')!;
      if (row.scrollWidth > row.clientWidth) problems.push(`the tab bar's row is ${row.scrollWidth}px in ${row.clientWidth}px`);
      for (const tab of bar.querySelectorAll<HTMLElement>('a')) {
        const label = tab.querySelector('span')!;
        const text = label.firstChild as Text;
        const box = tab.getBoundingClientRect();
        if (box.width < 44) problems.push(`"${text.data}" is ${box.width.toFixed(1)}px wide`);
        const own = label.getBoundingClientRect();
        if (own.left < box.left - 0.5 || own.right > box.right + 0.5) problems.push(`"${text.data}" spills out of its tab`);
        // A word broken in the middle sits on two lines.
        let at = 0;
        for (const word of text.data.split(' ')) {
          const range = document.createRange();
          range.setStart(text, at);
          range.setEnd(text, at + word.length);
          if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) problems.push(`"${word}" breaks mid-word`);
          at += word.length + 1;
        }
      }
    }
    const header = document.querySelector<HTMLElement>('.site-header-row')!;
    const end = header.getBoundingClientRect().right - parseFloat(getComputedStyle(header).paddingRight);
    for (const item of header.children) {
      const right = item.getBoundingClientRect().right;
      if (item.getClientRects().length && right > end + 0.5) problems.push(`the header's ${item.className} ends at ${right.toFixed(1)}px, past its margin at ${end.toFixed(1)}px`);
    }
    return problems;
  });
}

/**
 * Adds My care's tab to the tab bar, in this page only: the fifth tab of the one ordered list
 * (V27), which no build ships yet (V28). HANDOFF.md's labels ("My care", "Aking gamutan") and
 * SiteHeader.dc.html's icon, so the bar can be measured with the five tabs the designer did. With
 * `current`, it is the current tab instead of the page's own.
 */
export function addFifthTab(page: Page, current = false) {
  return page.evaluate((current) => {
    const list = document.querySelector('.tab-bar ul')!;
    const item = list.lastElementChild!.cloneNode(true) as HTMLElement;
    const link = item.querySelector('a')!;
    link.setAttribute('href', '#my-care');
    link.querySelector('path')!.setAttribute('d', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0');
    const label = link.querySelector('span')!;
    label.removeAttribute('data-t');
    label.textContent = document.documentElement.lang === 'fil' ? 'Aking gamutan' : 'My care';
    link.removeAttribute('aria-current');
    if (current) {
      for (const other of list.querySelectorAll('a[aria-current]')) other.removeAttribute('aria-current');
      link.setAttribute('aria-current', 'page');
    }
    list.append(item);
  }, current);
}
