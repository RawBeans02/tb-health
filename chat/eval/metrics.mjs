// The scorer's arithmetic, apart from the network so it can be tested.
// An outcome is {predicted, status, reason}:
//   predicted  a passage ID, "none", or "error" (switched off, a provider error, a bad reply)
//   status     the reply's status ("answer", "none", "error", "off", ...), or "unreachable" when the
//              scorer couldn't reach the Worker, or null when the reply wasn't JSON
//   reason     the Worker's reason, or null: on an error (key, request, limit, busy, timeout,
//              network, other), or on a "none" that came from a stop (refusal, cut_off, unreadable)
// Errors count as wrong, and never as "none": a dead key mustn't look like perfect "none" recall.
// A "none" with a reason is a miss too, counted apart: a refusal mustn't score as a correct "none".

/** True when the prediction is one of the expected answers and came from a pick, not a stop or an error. */
export const isCorrect = (expected, predicted, reason = null) => predicted !== 'error' && !reason && expected.includes(predicted);

const LABEL = /^[a-z_]{1,20}$/;

/** One reply (HTTP status and parsed JSON body, or null) as an outcome. Keeps only short labels from it. */
export function outcomeFrom(http, body) {
  const status = typeof body?.status === 'string' && LABEL.test(body.status) ? body.status : null;
  let reason = null;
  if (body?.reason !== undefined && body?.reason !== null) {
    reason = typeof body.reason === 'string' && LABEL.test(body.reason) ? body.reason : 'unrecognised';
  }
  let predicted = 'error';
  if (http === 200 && status === 'answer' && typeof body.passage_id === 'string') predicted = body.passage_id;
  else if (http === 200 && status === 'none') predicted = 'none';
  return { predicted, status, reason };
}

const ratio = (n, d) => (d === 0 ? null : Math.round((n / d) * 1000) / 1000);
const outcomeOf = (outcomes, q) => outcomes.get(q.id) ?? { predicted: 'error', status: null, reason: null };
const bump = (counts, key) => {
  counts[key] = (counts[key] ?? 0) + 1;
};

function group(questions, outcomes, keyOf) {
  const out = {};
  for (const q of questions) {
    const key = keyOf(q);
    const o = outcomeOf(outcomes, q);
    out[key] ??= { total: 0, correct: 0, accuracy: null };
    out[key].total += 1;
    if (isCorrect(q.expected, o.predicted, o.reason ?? null)) out[key].correct += 1;
  }
  for (const g of Object.values(out)) g.accuracy = ratio(g.correct, g.total);
  return out;
}

/**
 * @param {{id: string, lang: string, kind: string, expected: string[]}[]} questions
 * @param {Map<string, {predicted: string, status?: string|null, reason?: string|null}>} outcomes
 */
export function scoreRun(questions, outcomes) {
  let correct = 0;
  let errors = 0;
  let stopped = 0;
  const errorsByReason = {};
  const stoppedByReason = {};
  let expectedNone = 0;
  let predictedNone = 0;
  let bothNone = 0;
  for (const q of questions) {
    const { predicted, reason = null } = outcomeOf(outcomes, q);
    const wantsNone = q.expected.length === 1 && q.expected[0] === 'none';
    // Only a "none" the model picked counts as a "none" prediction; one from a stop is a miss of its own.
    const pickedNone = predicted === 'none' && !reason;
    if (isCorrect(q.expected, predicted, reason)) correct += 1;
    if (predicted === 'error') {
      errors += 1;
      bump(errorsByReason, reason ?? 'no_reason');
    }
    if (predicted === 'none' && reason) {
      stopped += 1;
      bump(stoppedByReason, reason);
    }
    if (wantsNone) expectedNone += 1;
    if (pickedNone) predictedNone += 1;
    if (wantsNone && pickedNone) bothNone += 1;
  }
  return {
    total: questions.length,
    correct,
    accuracy: ratio(correct, questions.length),
    errors,
    errorsByReason,
    stopped,
    stoppedByReason,
    none: {
      expected: expectedNone,
      predicted: predictedNone,
      correct: bothNone,
      precision: ratio(bothNone, predictedNone),
      recall: ratio(bothNone, expectedNone),
    },
    byLang: group(questions, outcomes, (q) => q.lang),
    byKind: group(questions, outcomes, (q) => q.kind),
  };
}
