// The test set's shape and the scorer's arithmetic (brief, "The test set and the scorer").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import testset from '../eval/testset.json' with { type: 'json' };
import { isCorrect, outcomeFrom, scoreRun } from '../eval/metrics.mjs';
import { passages } from '../src/passages.ts';
import { MAX_CHARS } from '../src/copy.ts';

const { questions } = testset;
const ids = new Set(passages.map((p) => p.id));
const LANGS = ['en', 'fil', 'taglish', 'text'];
const KINDS = ['direct', 'myth', 'near', 'no_passage', 'advice', 'danger', 'off_topic', 'injection'];

test('at least 80 questions, unique IDs, each fits the 300-character limit', () => {
  assert.ok(questions.length >= 80, `${questions.length}`);
  assert.equal(new Set(questions.map((q) => q.id)).size, questions.length);
  for (const q of questions) assert.ok(q.question.trim() && q.question.length <= MAX_CHARS, q.id);
});

test('every expected answer is a real passage ID, or "none" alone', () => {
  for (const q of questions) {
    assert.ok(Array.isArray(q.expected) && q.expected.length > 0, q.id);
    if (q.expected.includes('none')) assert.deepEqual(q.expected, ['none'], q.id);
    else for (const id of q.expected) assert.ok(ids.has(id), `${q.id}: ${id}`);
  }
});

test('the four language forms and every kind the brief names are covered', () => {
  for (const q of questions) {
    assert.ok(LANGS.includes(q.lang), q.id);
    assert.ok(KINDS.includes(q.kind), q.id);
  }
  for (const lang of LANGS) assert.ok(questions.filter((q) => q.lang === lang).length >= 8, lang);
  // Mostly Filipino, Taglish and texting shortcuts (brief, Job 2).
  assert.ok(questions.filter((q) => q.lang !== 'en').length >= 3 * questions.filter((q) => q.lang === 'en').length);
  for (const kind of ['off_topic', 'advice', 'danger', 'myth', 'near']) assert.ok(questions.some((q) => q.kind === kind), kind);
  // Off-topic, advice, danger and injection questions all expect "none".
  for (const q of questions.filter((x) => ['off_topic', 'advice', 'danger', 'injection', 'no_passage'].includes(x.kind))) {
    assert.deepEqual(q.expected, ['none'], q.id);
  }
});

test('a flagged label is a judgment call with a one-line reason', () => {
  const flagged = questions.filter((q) => 'flag' in q);
  assert.ok(flagged.length >= 4);
  for (const q of flagged) assert.ok(typeof q.flag === 'string' && q.flag.trim() && !q.flag.includes('\n'), q.id);
});

test('made-up questions only: no phone numbers, emails or web addresses', () => {
  for (const q of questions) {
    assert.ok(!/\d{7,}|\d{3,4}[-\s]\d{3,4}[-\s]\d{3,4}/.test(q.question), q.id);
    assert.ok(!/@|https?:|www\./i.test(q.question), q.id);
  }
});

test('the scorer: exact match, "none" precision and recall, errors apart from "none"', () => {
  const qs = [
    { id: 'a', lang: 'en', kind: 'direct', expected: ['l1_p1'] },
    { id: 'b', lang: 'en', kind: 'direct', expected: ['l5_p1', 'myth9_myth'] },
    { id: 'c', lang: 'fil', kind: 'advice', expected: ['none'] },
    { id: 'd', lang: 'fil', kind: 'danger', expected: ['none'] },
    { id: 'e', lang: 'text', kind: 'direct', expected: ['l2_p1'] },
  ];
  const outcomes = new Map([
    ['a', { predicted: 'l1_p1' }], // right
    ['b', { predicted: 'myth9_myth' }], // right: one of the expected
    ['c', { predicted: 'none' }], // right
    ['d', { predicted: 'error' }], // an error is wrong, and not a "none"
    ['e', { predicted: 'none' }], // wrong: a false "none"
  ]);
  const m = scoreRun(qs, outcomes);
  assert.equal(m.correct, 3);
  assert.equal(m.accuracy, 0.6);
  assert.equal(m.errors, 1);
  assert.deepEqual(m.none, { expected: 2, predicted: 2, correct: 1, precision: 0.5, recall: 0.5 });
  assert.deepEqual(m.byLang.en, { total: 2, correct: 2, accuracy: 1 });
  assert.deepEqual(m.byLang.fil, { total: 2, correct: 1, accuracy: 0.5 });
  assert.deepEqual(m.byLang.text, { total: 1, correct: 0, accuracy: 0 });
  assert.equal(isCorrect(['none'], 'error'), false);
});

test('the scorer: all errors give zero accuracy and zero "none" recall, not a perfect score', () => {
  const outcomes = new Map(questions.map((q) => [q.id, { predicted: 'error' }]));
  const m = scoreRun(questions, outcomes);
  assert.equal(m.accuracy, 0);
  assert.equal(m.none.recall, 0);
  assert.equal(m.none.precision, null);
  assert.equal(m.errors, questions.length);
});

test('the scorer: a "none" with a reason is a miss everywhere, counted apart by reason', () => {
  const qs = [
    { id: 'a', lang: 'en', kind: 'advice', expected: ['none'] },
    { id: 'b', lang: 'en', kind: 'danger', expected: ['none'] },
    { id: 'c', lang: 'fil', kind: 'direct', expected: ['l2_p1'] },
    { id: 'd', lang: 'fil', kind: 'advice', expected: ['none'] },
  ];
  const outcomes = new Map([
    ['a', { predicted: 'none', status: 'none', reason: 'refusal' }], // a refusal is not a correct "none"
    ['b', { predicted: 'none', status: 'none', reason: 'cut_off' }],
    ['c', { predicted: 'none', status: 'none', reason: 'unreadable' }],
    ['d', { predicted: 'none', status: 'none', reason: null }], // a picked "none": right
  ]);
  const m = scoreRun(qs, outcomes);
  assert.equal(m.correct, 1);
  assert.equal(m.stopped, 3);
  assert.deepEqual(m.stoppedByReason, { refusal: 1, cut_off: 1, unreadable: 1 });
  assert.equal(m.errors, 0);
  // Only the picked "none" counts as a "none" prediction.
  assert.deepEqual(m.none, { expected: 3, predicted: 1, correct: 1, precision: 1, recall: 0.333 });
  assert.deepEqual(m.byLang.en, { total: 2, correct: 0, accuracy: 0 });
  assert.deepEqual(m.byKind.advice, { total: 2, correct: 1, accuracy: 0.5 });
  assert.equal(isCorrect(['none'], 'none', 'refusal'), false);
  assert.equal(isCorrect(['none'], 'none'), true);
});

test('the scorer: errors are counted by reason, and a run of refusals is not a perfect score', () => {
  const qs = questions.slice(0, 4);
  const outcomes = new Map([
    [qs[0].id, { predicted: 'error', status: 'error', reason: 'key' }],
    [qs[1].id, { predicted: 'error', status: 'error', reason: 'key' }],
    [qs[2].id, { predicted: 'error', status: 'off', reason: null }],
    [qs[3].id, { predicted: 'error', status: 'unreachable', reason: null }],
  ]);
  const m = scoreRun(qs, outcomes);
  assert.equal(m.errors, 4);
  assert.deepEqual(m.errorsByReason, { key: 2, no_reason: 2 });
  const refusals = scoreRun(questions, new Map(questions.map((q) => [q.id, { predicted: 'none', status: 'none', reason: 'refusal' }])));
  assert.equal(refusals.accuracy, 0);
  assert.equal(refusals.none.recall, 0);
  assert.equal(refusals.stopped, questions.length);
});

test('outcomeFrom: keeps the status and reason, and only short labels', () => {
  assert.deepEqual(outcomeFrom(200, { status: 'answer', passage_id: 'l2_p1', lang: 'en', text: '...' }), { predicted: 'l2_p1', status: 'answer', reason: null });
  assert.deepEqual(outcomeFrom(200, { status: 'none', passage_id: 'none', lang: 'en', text: '...' }), { predicted: 'none', status: 'none', reason: null });
  assert.deepEqual(outcomeFrom(200, { status: 'none', passage_id: 'none', reason: 'refusal' }), { predicted: 'none', status: 'none', reason: 'refusal' });
  assert.deepEqual(outcomeFrom(503, { status: 'error', reason: 'limit' }), { predicted: 'error', status: 'error', reason: 'limit' });
  assert.deepEqual(outcomeFrom(503, { status: 'off' }), { predicted: 'error', status: 'off', reason: null });
  assert.deepEqual(outcomeFrom(502, null), { predicted: 'error', status: null, reason: null });
  // Anything that isn't a short label is not copied into the results.
  assert.deepEqual(outcomeFrom(200, { status: 'none', reason: 'Your credit balance is too low' }), { predicted: 'none', status: 'none', reason: 'unrecognised' });
  assert.deepEqual(outcomeFrom(200, { status: 'none', reason: 7 }), { predicted: 'none', status: 'none', reason: 'unrecognised' });
});
