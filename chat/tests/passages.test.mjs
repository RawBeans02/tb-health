// The passages (brief, "The passages"): built from the site's approved Learn copy, with L6, any
// REVIEW or VERIFY string, Check, headings, figures, aria text and action labels left out, and each
// passage's text equal to its content file's. Re-derives the set here, apart from the build script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { learn } from '../../src/content/learn.ts';
import { chrome } from '../../src/content/chrome.ts';
import { about } from '../../src/content/about.ts';
import passages from '../passages.json' with { type: 'json' };
import site from '../src/site-lines.json' with { type: 'json' };

const BLOCKED = ['REVIEW', 'VERIFY'];
const blocked = (str) => (str.flags ?? []).some((f) => BLOCKED.includes(f));

test('no passage has a REVIEW or VERIFY flag, from itself or a source string', () => {
  for (const p of passages) {
    assert.ok(!p.flags.some((f) => BLOCKED.includes(f)), p.id);
    for (const key of p.source.keys) assert.ok(!blocked(learn[key]), `${p.id} <- ${key}`);
  }
});

test('every passage comes from learn.ts: nothing from Check, nothing from L6', () => {
  for (const p of passages) {
    assert.equal(p.source.file, 'src/content/learn.ts', p.id);
    assert.ok(!/check/i.test(JSON.stringify(p.source)), p.id);
    assert.ok(!p.id.startsWith('l6_') && !p.source.keys.some((k) => k.startsWith('l6_')), p.id);
    for (const key of p.source.keys) assert.ok(key in learn, `${p.id} <- ${key}`);
  }
});

test('no heading, figure label, aria text or action label is a passage', () => {
  for (const p of passages) {
    for (const key of p.source.keys.filter((k) => k !== 'myth' && k !== 'fact')) {
      assert.ok(!/_h$|_fig_|aria|_action\d|^h1$/.test(key), `${p.id} <- ${key}`);
    }
  }
  const ids = new Set(passages.map((p) => p.id));
  for (const key of ['l5_action1', 'l5_action2', 'l1_h', 'l1_fig_title', 'l2_fig_ariaAir', 'h1', 'contents']) assert.ok(!ids.has(key), key);
});

test("each passage's text equals its content file's", () => {
  for (const p of passages) {
    if (/^myth\d+_myth$/.test(p.id)) {
      // A myth passage's ID is the myth's own content key; its fact comes with it.
      const m = learn[p.id];
      const f = learn[p.id.replace(/_myth$/, '_fact')];
      assert.equal(p.en, `${learn.myth.en}: ${m.en}\n${learn.fact.en}: ${f.en}`, p.id);
      assert.equal(p.fil, `${learn.myth.fil}: ${m.fil}\n${learn.fact.fil}: ${f.fil}`, p.id);
      assert.deepEqual(p.source.keys, [p.id, p.id.replace(/_myth$/, '_fact'), 'myth', 'fact'], p.id);
      assert.deepEqual(p.source.src, [...m.src, ...f.src], p.id);
    } else {
      assert.equal(p.en, learn[p.id].en, p.id);
      assert.equal(p.fil, learn[p.id].fil, p.id);
      assert.deepEqual(p.source.src, [...learn[p.id].src], p.id);
    }
  }
});

test('the set is exactly L1 to L5 and L7 to L9 body text plus the nine myth pairs', () => {
  const expected = Object.keys(learn).filter((k) => /^l[1-57-9]_(p|ol|ul)\d+$/.test(k) && !blocked(learn[k]));
  for (const k of Object.keys(learn)) {
    const m = /^myth(\d+)_myth$/.exec(k);
    if (m && !blocked(learn[k]) && !blocked(learn[`myth${m[1]}_fact`])) expected.push(k);
  }
  assert.deepEqual(passages.map((p) => p.id), expected);
  // Every ID is a content key of learn.ts.
  for (const p of passages) assert.ok(p.id in learn, p.id);
  assert.equal(passages.length, 29);
});

test('flags are kept: FIL-REVIEW where a source string has it', () => {
  for (const p of passages) {
    const sources = p.source.keys.map((k) => learn[k]);
    const want = [...new Set(sources.flatMap((s) => s.flags ?? []))].sort();
    assert.deepEqual([...p.flags].sort(), want, p.id);
  }
  assert.ok(passages.find((p) => p.id === 'l5_ol1').flags.includes('FIL-REVIEW'));
  assert.ok(passages.find((p) => p.id === 'myth1_myth').flags.includes('FIL-REVIEW'));
});

test('IDs are unique and every passage has English and Filipino', () => {
  assert.equal(new Set(passages.map((p) => p.id)).size, passages.length);
  for (const p of passages) assert.ok(p.en.trim() && p.fil.trim(), p.id);
});

test('the site lines are verbatim from chrome.ts and about.ts', () => {
  const pairs = {
    emergencyLead: chrome.emergencyLead,
    emergencyCall: chrome.emergencyCall,
    disclaimer: about.disclaimerTextNoCheck,
    langGroup: chrome.langGroup,
    langEn: chrome.langEn,
    langFil: chrome.langFil,
    learn: chrome.nav_learn,
  };
  assert.deepEqual(Object.keys(site).sort(), Object.keys(pairs).sort());
  for (const [key, str] of Object.entries(pairs)) {
    assert.equal(site[key].en, str.en, key);
    assert.equal(site[key].fil, str.fil, key);
  }
  // The short disclaimer, about.ts lines 29 to 30 at 0636d6f: no symptom-checker sentence.
  assert.ok(!/symptom checker/i.test(site.disclaimer.en));
});
