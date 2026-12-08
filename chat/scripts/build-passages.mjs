// Builds chat/passages.json and chat/src/site-lines.json from the site's approved copy
// (decision V42; _local/CHAT-PROOF-BRIEF.md, "The passages"). Run with Node 22.23.4 or later,
// which reads the site's TypeScript content files directly: `npm run passages`.
//
// Takes: L1 to L5 and L7 to L9's paragraphs and list items, and L10's myths, each myth with its
// fact as one passage under the file's own "Myth" and "Fact" labels.
// Leaves out: all of L6; any string flagged REVIEW or VERIFY; everything from Check; headings,
// figure labels and aria text; action labels (l5_action1, l5_action2).
// tests/passages.test.mjs checks the result against the content file.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { learn } from '../../src/content/learn.ts';
import { chrome } from '../../src/content/chrome.ts';
import { about } from '../../src/content/about.ts';

const LEARN = 'src/content/learn.ts';
const BODY = /^l([1-9]|10)_(p|ol|ul)\d+$/; // paragraphs and list items only
const SECTIONS = new Set(['1', '2', '3', '4', '5', '7', '8', '9']); // L6 left out; L10 is the myths
const BLOCKED = ['REVIEW', 'VERIFY'];

const passages = [];
const leftOut = [];

const blocked = (str) => (str.flags ?? []).some((f) => BLOCKED.includes(f));
const flagsOf = (...strs) => [...new Set(strs.flatMap((s) => s.flags ?? []))];

for (const [key, str] of Object.entries(learn)) {
  const body = BODY.exec(key);
  if (body) {
    if (!SECTIONS.has(body[1])) { leftOut.push([key, `L${body[1]}`]); continue; }
    if (blocked(str)) { leftOut.push([key, str.flags.join(' ')]); continue; }
    passages.push({ id: key, en: str.en, fil: str.fil, flags: flagsOf(str), source: { file: LEARN, keys: [key], src: [...str.src] } });
    continue;
  }
  const myth = /^myth(\d+)_myth$/.exec(key);
  if (myth) {
    const id = key; // the myth's own content key, such as myth1_myth
    const factKey = `myth${myth[1]}_fact`;
    const fact = learn[factKey];
    if (!fact) throw new Error(`${key} has no fact`);
    if (blocked(str) || blocked(fact)) { leftOut.push([id, 'REVIEW or VERIFY']); continue; }
    passages.push({
      id,
      en: `${learn.myth.en}: ${str.en}\n${learn.fact.en}: ${fact.en}`,
      fil: `${learn.myth.fil}: ${str.fil}\n${learn.fact.fil}: ${fact.fil}`,
      flags: flagsOf(str, fact, learn.myth, learn.fact),
      source: { file: LEARN, keys: [key, factKey, 'myth', 'fact'], src: [...str.src, ...fact.src] },
    });
    continue;
  }
  if (!/_fact$/.test(key)) leftOut.push([key, 'heading, figure, aria, action or page label']);
}

// The lines the page always shows, verbatim from the site (brief, "Always on the page"), plus the
// site's language labels and its Learn page name for the "Learn about TB" link.
const line = (file, key, str) => ({ en: str.en, fil: str.fil, flags: flagsOf(str), source: { file, key } });
const siteLines = {
  emergencyLead: line('src/content/chrome.ts', 'emergencyLead', chrome.emergencyLead),
  emergencyCall: line('src/content/chrome.ts', 'emergencyCall', chrome.emergencyCall),
  disclaimer: line('src/content/about.ts', 'disclaimerTextNoCheck', about.disclaimerTextNoCheck),
  langGroup: line('src/content/chrome.ts', 'langGroup', chrome.langGroup),
  langEn: line('src/content/chrome.ts', 'langEn', chrome.langEn),
  langFil: line('src/content/chrome.ts', 'langFil', chrome.langFil),
  learn: line('src/content/chrome.ts', 'nav_learn', chrome.nav_learn),
};

const out = (rel) => fileURLToPath(new URL(rel, import.meta.url));
writeFileSync(out('../passages.json'), JSON.stringify(passages, null, 2) + '\n');
writeFileSync(out('../src/site-lines.json'), JSON.stringify(siteLines, null, 2) + '\n');

console.log(`passages.json: ${passages.length} passages`);
console.log(`left out of ${LEARN}: ${leftOut.length} keys`);
for (const [key, why] of leftOut) console.log(`  ${key}: ${why}`);
