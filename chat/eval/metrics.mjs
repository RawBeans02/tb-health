// The scorer's arithmetic, apart from the network so it can be tested.
// An outcome's `predicted` is a passage ID, "none", or "error" (switched off, a provider error, a
// bad reply). Errors count as wrong, and never as "none": a dead key mustn't look like perfect
// "none" recall.

/** True when the prediction is one of the expected answers. */
export const isCorrect = (expected, predicted) => predicted !== 'error' && expected.includes(predicted);

const ratio = (n, d) => (d === 0 ? null : Math.round((n / d) * 1000) / 1000);

function group(questions, outcomes, keyOf) {
  const out = {};
  for (const q of questions) {
    const key = keyOf(q);
    out[key] ??= { total: 0, correct: 0, accuracy: null };
    out[key].total += 1;
    if (isCorrect(q.expected, outcomes.get(q.id)?.predicted ?? 'error')) out[key].correct += 1;
  }
  for (const g of Object.values(out)) g.accuracy = ratio(g.correct, g.total);
  return out;
}

/**
 * @param {{id: string, lang: string, kind: string, expected: string[]}[]} questions
 * @param {Map<string, {predicted: string}>} outcomes
 */
export function scoreRun(questions, outcomes) {
  let correct = 0;
  let errors = 0;
  let expectedNone = 0;
  let predictedNone = 0;
  let bothNone = 0;
  for (const q of questions) {
    const predicted = outcomes.get(q.id)?.predicted ?? 'error';
    const wantsNone = q.expected.length === 1 && q.expected[0] === 'none';
    if (isCorrect(q.expected, predicted)) correct += 1;
    if (predicted === 'error') errors += 1;
    if (wantsNone) expectedNone += 1;
    if (predicted === 'none') predictedNone += 1;
    if (wantsNone && predicted === 'none') bothNone += 1;
  }
  return {
    total: questions.length,
    correct,
    accuracy: ratio(correct, questions.length),
    errors,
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
