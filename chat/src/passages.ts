// The approved passages, built from the site's Learn copy by scripts/build-passages.mjs.
// A provider only ever names one of these IDs; the Worker prints the passage's own text.
import data from '../passages.json' with { type: 'json' };

export type Lang = 'en' | 'fil';

export interface Passage {
  id: string;
  en: string;
  fil: string;
  flags: string[];
  source: { file: string; keys: string[]; src: string[] };
}

export const passages: readonly Passage[] = data;

const byId = new Map(passages.map((p) => [p.id, p]));

export function getPassage(id: unknown): Passage | undefined {
  return typeof id === 'string' ? byId.get(id) : undefined;
}

/** The IDs a provider may answer with, plus "none". */
export const answerIds: readonly string[] = [...passages.map((p) => p.id), 'none'];
