// The chat page, its stylesheet and its script. Everything is served by this Worker: no outside
// scripts, fonts or images, so the security policy can stay 'self'-only. The form posts (never
// GET), so a question can't reach a URL even when the script doesn't run.
import { copy, learnUrl, MAX_CHARS } from './copy.ts';
import site from './site-lines.json' with { type: 'json' };
import type { Lang } from './passages.ts';

export type AnswerView = { status: 'answer'; text: string } | { status: 'none' | 'off' | 'error' | 'invalid' | 'daily_limit' };

export interface PageState {
  lang: Lang;
  enabled: boolean;
  provider: 'claude' | 'stub';
  /** Only after a no-script form post. */
  answer?: AnswerView;
}

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** A passage's text as paragraphs, with the content files' *asterisks* as italics. */
export function passageHtml(text: string): string {
  return text
    .split('\n')
    .map((line) => `<p>${escape(line).replace(/\*([^*]+)\*/g, '<em>$1</em>')}</p>`)
    .join('');
}

/** The "no passage" line, with the site's page name linked to the live Learn page. */
export function noneHtml(lang: Lang): string {
  const text = copy.none[lang];
  const name = site.learn[lang];
  const at = text.lastIndexOf(name);
  if (at < 0) return `<p>${escape(text)}</p>`;
  return `<p>${escape(text.slice(0, at))}<a href="${learnUrl[lang]}">${escape(name)}</a>${escape(text.slice(at + name.length))}</p>`;
}

function answerHtml(lang: Lang, answer: AnswerView | undefined): string {
  if (!answer) return '';
  if (answer.status === 'answer') return passageHtml(answer.text);
  if (answer.status === 'none') return noneHtml(lang);
  if (answer.status === 'off') return `<p>${escape(copy.off[lang])}</p>`;
  if (answer.status === 'daily_limit') return `<p>${escape(copy.dailyLimit[lang])}</p>`;
  if (answer.status === 'invalid') return '';
  return `<p>${escape(copy.error[lang])}</p>`;
}

export function renderPage({ lang, enabled, provider, answer }: PageState): string {
  const t = (line: { en: string; fil: string }) => escape(line[lang]);
  const disabled = enabled ? '' : ' disabled';
  const current = (l: Lang) => (l === lang ? ' aria-current="true"' : '');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="same-origin">
<title>${t(copy.title)}</title>
<link rel="stylesheet" href="/app.css">
</head>
<body>
<header class="bar">
<nav aria-label="${t(site.langGroup)}"><a href="/" hreflang="en" lang="en"${current('en')}>${t(site.langEn)}</a> <a href="/fil" hreflang="fil" lang="fil"${current('fil')}>${t(site.langFil)}</a></nav>
</header>
<main>
<h1>${t(copy.title)}</h1>
<p class="emergency"><strong>${t(site.emergencyLead)}</strong> <a href="tel:911">${t(site.emergencyCall)}</a></p>
<p class="note">${t(copy.testNote)}</p>
<p class="ai">${t(copy.aiLine)}</p>
${provider === 'stub' ? `<p class="stub">${t(copy.stub)}</p>\n` : ''}${enabled ? '' : `<p class="off" role="status">${t(copy.off)}</p>\n`}<form id="ask" method="post" action="${lang === 'fil' ? '/fil' : '/'}">
<label for="q">${t(copy.inputLabel)}</label>
<textarea id="q" name="question" maxlength="${MAX_CHARS}" rows="3" required${disabled}></textarea>
<input type="hidden" name="lang" value="${lang}">
<div class="row"><p id="count" data-template="${t(copy.count)}">${escape(copy.count[lang].replace('{n}', '0'))}</p><button type="submit"${disabled}>${t(copy.button)}</button></div>
</form>
<section id="answer" aria-live="polite">${answerHtml(lang, answer)}</section>
<template id="t-none">${noneHtml(lang)}</template>
<template id="t-off"><p>${t(copy.off)}</p></template>
<template id="t-error"><p>${t(copy.error)}</p></template>
<template id="t-limit"><p>${t(copy.dailyLimit)}</p></template>
</main>
<footer><p>${t(site.disclaimer)}</p></footer>
<script src="/app.js" defer></script>
</body>
</html>
`;
}

export const css = `:root{color-scheme:light dark;--bg:#fff;--fg:#1d2327;--muted:#4a5560;--line:#d4dadf;--accent:#0b6b62;--accent-fg:#fff;--soft:#eef4f3;--warn:#8a1c1c}
@media (prefers-color-scheme:dark){:root{--bg:#161618;--fg:#eceff1;--muted:#b4bdc4;--line:#3a3f44;--accent:#5fc4b8;--accent-fg:#0d1a19;--soft:#1f2a29;--warn:#ff9b9b}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:18px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.bar,main,footer{max-width:40rem;margin:0 auto;padding:0 16px}
.bar{padding-top:12px;padding-bottom:12px;border-bottom:1px solid var(--line)}
.bar a{color:var(--fg);margin-right:12px}
.bar a[aria-current]{font-weight:700;text-decoration:none}
h1{font-size:1.6rem;line-height:1.25;margin:24px 0 12px}
.emergency{font-weight:600;color:var(--warn)}
.emergency a{color:inherit}
.note,.stub{color:var(--muted)}
.ai{background:var(--soft);border-left:4px solid var(--accent);padding:8px 12px}
.off{font-weight:700}
label{display:block;font-weight:600;margin:16px 0 6px}
textarea{width:100%;font:inherit;padding:10px;border:1px solid var(--muted);border-radius:6px;background:var(--bg);color:var(--fg);resize:vertical}
.row{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
#count{color:var(--muted);margin:8px 0}
button{font:inherit;font-weight:600;padding:10px 24px;border:0;border-radius:6px;background:var(--accent);color:var(--accent-fg);cursor:pointer}
button:disabled,textarea:disabled{opacity:.55;cursor:not-allowed}
#answer{margin:20px 0;min-height:2rem}
#answer:not(:empty){border-top:1px solid var(--line);padding-top:8px}
#answer[aria-busy]{opacity:.5}
#answer a{color:var(--accent)}
footer{border-top:1px solid var(--line);margin-top:32px;padding-top:12px;padding-bottom:32px;color:var(--muted);font-size:.9rem}
`;

export const js = `(() => {
  const form = document.getElementById('ask');
  if (!form) return;
  const q = form.querySelector('textarea');
  const button = form.querySelector('button');
  const count = document.getElementById('count');
  const out = document.getElementById('answer');
  const lang = form.elements.lang.value;
  const update = () => { count.textContent = count.dataset.template.replace('{n}', String(q.value.length)); };
  q.addEventListener('input', update);
  update();
  const show = (id) => out.replaceChildren(document.getElementById(id).content.cloneNode(true));
  const showPassage = (text) => out.replaceChildren(...text.split('\\n').map((line) => {
    const p = document.createElement('p');
    line.split(/\\*([^*]+)\\*/).forEach((part, i) => {
      if (i % 2) { const em = document.createElement('em'); em.textContent = part; p.append(em); }
      else if (part) p.append(part);
    });
    return p;
  }));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const question = q.value.trim();
    if (!question || button.disabled) return;
    button.disabled = true;
    out.setAttribute('aria-busy', 'true');
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, lang }),
        credentials: 'omit',
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (data.status === 'answer' && typeof data.text === 'string') showPassage(data.text);
      else if (data.status === 'none') show('t-none');
      else if (data.status === 'off') show('t-off');
      else if (data.status === 'daily_limit') show('t-limit');
      else show('t-error');
    } catch {
      show('t-error');
    } finally {
      button.disabled = false;
      out.removeAttribute('aria-busy');
    }
  });
})();
`;
