// Every new line on the chat page (brief, "New words on the page"). The English is the lead's
// proposal, which the lead takes to the owner before the deploy; the Filipino is the builder's draft,
// flagged FIL-REVIEW. `aiLine` is the owner's, quoted in decision V42 (its Filipino is FIL-REVIEW
// there). `dailyLimit` is the lead's in both languages (see its note). The lines taken verbatim from
// the site are in site-lines.json, built by scripts/build-passages.mjs. No other new line is added
// without the lead.
export interface Line {
  en: string;
  fil: string;
  origin: 'lead' | 'decision:V42';
  flags: readonly 'FIL-REVIEW'[];
}

const lead = (en: string, fil: string): Line => ({ en, fil, origin: 'lead', flags: ['FIL-REVIEW'] });

export const copy = {
  title: lead('Ask about TB (test version)', 'Magtanong tungkol sa TB (bersyong pansubok)'),
  testNote: lead(
    "This is a test. Use made-up questions only. Don't type your name, your number or anything about a real person's health.",
    'Pagsubok lang ito. Gawa-gawang tanong lang ang gamitin. Huwag i-type ang pangalan mo, ang numero mo, o anumang tungkol sa kalusugan ng totoong tao.',
  ),
  inputLabel: lead('Your question', 'Ang tanong mo'),
  button: lead('Ask', 'Itanong'),
  /** `{n}` is the number of characters typed. */
  count: lead('{n} of 300 characters', '{n} sa 300 na character'),
  /** "Learn about TB" / "Alamin ang TB" is the site's name for the page and links to it. */
  none: lead(
    'No approved text answers this question. Try other words, or read Learn about TB.',
    'Walang aprubadong teksto na sumasagot sa tanong na ito. Subukan ang ibang salita, o basahin ang Alamin ang TB.',
  ),
  off: lead('This test is switched off.', 'Naka-off ang pagsubok na ito.'),
  stub: lead('No AI yet: answers come from simple word matching.', 'Wala pang AI: galing ang mga sagot sa simpleng pagtutugma ng mga salita.'),
  error: lead("The test can't answer right now. Try again later.", 'Hindi makasagot ang pagsubok ngayon. Subukan ulit mamaya.'),
  /**
   * The 21st question of the day (the daily limit, decision V42). Origin: proposed by the lead
   * 11 Dec, waiting for the owner's OK. Both the English and the Filipino are the lead's; the
   * Filipino is FIL-REVIEW.
   */
  dailyLimit: lead(
    "You've asked 20 questions today. That's the limit for one day. Try again tomorrow.",
    'Nakapagtanong ka na ng 20 ngayong araw. Iyan ang limitasyon sa isang araw. Subukan ulit bukas.',
  ),
  aiLine: {
    en: 'An AI picks which approved text answers your question. It does not write the answer.',
    fil: 'AI ang pumipili kung aling aprubadong teksto ang sasagot sa tanong mo. Hindi ito ang sumusulat ng sagot.',
    origin: 'decision:V42',
    flags: ['FIL-REVIEW'],
  },
} satisfies Record<string, Line>;

/** The live site's Learn page, which the "no passage" line links to. */
export const learnUrl = { en: 'https://tb-ph.pages.dev/learn', fil: 'https://tb-ph.pages.dev/fil/learn' } as const;

export const MAX_CHARS = 300;
