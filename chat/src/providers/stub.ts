// The stand-in provider: simple keyword matching, no network and no key. It answers whenever
// ANTHROPIC_API_KEY isn't set, and the page then shows the stand-in note. It is a plumbing check,
// not a judge of meaning: the first rule that matches wins, and no match means "none".
import type { Provider } from './types.ts';

const RULES: ReadonlyArray<readonly [RegExp, string]> = [
  // The myths first: their wording is the most specific.
  [/namamana|hereditary|inherit|\bmana\b|\blahi\b|genes?\b|genetic/, 'myth1_myth'],
  [/plato|baso|kubyertos|kutsara|utensil|plates?\b|glass(es)?\b|spoon/, 'myth2_myth'],
  [/handshake|shak\w* hands|kamay|hawak|touch/, 'myth3_myth'],
  [/pawis|sweat/, 'myth4_myth'],
  [/mahirap|\bpoor\b/, 'myth5_myth'],
  [/syrup|gamot sa ubo|cough medicine/, 'myth7_myth'],
  [/(stop|itigil|tigil|ihinto).{0,30}(gamot|med|pills?|treatment)|(gamot|med|pills?).{0,30}(stop|itigil|tigil|ihinto)/, 'myth8_myth'],
  [/(di|hindi|not|can'?t|cannot|never|wala).{0,20}(gumagaling|cured?|curable)|expensive|\bmahal\b|magkano/, 'myth9_myth'],
  // Then the Learn sections.
  [/resistant|dr-?tb|\bmdr\b|rifampicin/, 'l7_p1'],
  [/\bbcg\b|bakuna|vaccin/, 'l8_ul4'],
  [/\btpt\b|preventive|household|kasama sa bahay|kasambahay/, 'l8_ul3'],
  [/bintana|window|fresh air|ventilat/, 'l8_ul1'],
  [/\bmask\b|takpan|cover (your|my) cough/, 'l8_ul2'],
  [/plema|sputum|phlegm|xpert|lamp/, 'l5_ol2'],
  [/xray|yakap|konsulta|philhealth/, 'l5_ol1'],
  [/libre|\bfree\b|\btest(ed|ing)?\b|pasuri|magpatest|saan|where/, 'l5_p1'],
  [/kalat|spread|hawa|contagious|catch/, 'l2_p1'],
  [/\b(bata|child|children|kids?|anak)\b/, 'l3_p3'],
  [/sintomas|symptom|senyales|signs?\b|\bubo\b|cough/, 'l3_p1'],
  [/risk|panganib|diabetes|\bhiv\b|smok|naninigarilyo/, 'l4_p1'],
  [/gastos|\bcost|pamasahe|tulong|support/, 'l9_p2'],
  [/kasalanan|fault|hiya|stigma|shame/, 'l9_p1'],
  [/iwas|prevent/, 'l8_p1'],
  [/dala|carr(y|ies|ying)|latent/, 'l1_p2'],
  [/ano ang tb|what is tb|tuberculosis|mycobacterium/, 'l1_p1'],
];

export function stubPick(question: string): string {
  const text = question.toLowerCase().replace(/x-ray/g, 'xray');
  for (const [pattern, id] of RULES) if (pattern.test(text)) return id;
  return 'none';
}

export const stubProvider: Provider = {
  name: 'stub',
  pick: async (question) => stubPick(question),
};
