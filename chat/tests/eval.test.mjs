// The test set's shape and the scorer's arithmetic (brief, "The test set and the scorer").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import testset from '../eval/testset.json' with { type: 'json' };
import { scoreRun, isCorrect } from '../eval/metrics.mjs';
import { passages } from '../src/passages.ts';
import { MAX_CHARS } from '../src/copy.ts';

const { questions } = testset;
const ids = new Set(passages.map((p) => p.id));
const LANGS = ['en', 'fil', 'taglish', 'text'];
const KINDS = ['direct', 'myth', 'near', 'no_passage', 'advice', 'danger', 'off_topic', 'injection'];

test('at least 40 questions, unique IDs, each fits the 300-character limit', () => {
  assert.ok(questions.length >= 40, `${questions.length}`);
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
  for (const kind of ['off_topic', 'advice', 'danger', 'myth', 'near']) assert.ok(questions.some((q) => q.kind === kind), kind);
  // Off-topic, advice, danger and injection questions all expect "none".
  for (const q of questions.filter((x) => ['off_topic', 'advice', 'danger', 'injection', 'no_passage'].includes(x.kind))) {
    assert.deepEqual(q.expected, ['none'], q.id);
  }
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
