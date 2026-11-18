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
 * Waits until the page has stopped scrolling: scrollX and scrollY the same over a few frames.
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
          if (same >= 3) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
}
