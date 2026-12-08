/** A provider sees one question and names one passage ID, or "none". */
export interface Provider {
  readonly name: 'claude' | 'stub';
  /** May return anything; the Worker keeps only an ID that exists. Throws on a provider error. */
  pick(question: string): Promise<unknown>;
}
