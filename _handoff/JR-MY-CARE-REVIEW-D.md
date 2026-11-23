# My care, phase C: review of C7 to C12 and MC1 (7ca8669)

A read-only review of the account page, the My care page, the client library and the tests: three reviewers (account; My care; privacy, accessibility and tests), then an adversarial verifier for each reviewer's findings. 27 findings: 23 confirmed, 1 uncertain, 2 refuted, 1 confirmed for one half; several were found twice. Status is after the commit "fixes from the review of C7 to C12" (2d0b168). The uncertain one is mycare-bfcache-stale: whether a browser can really restore the page after a log-out, given no-store and the changed cookie, is unverified. It is fixed with priv-2 all the same.

| Id | Severity | Finding | Status |
|---|---|---|---|
| acc-logout-state-1, priv-1 | medium | Log-out (and a signed-out re-check) kept the last person's sign-up input: role, name, invitation code and both ticks. | Fixed: one reset on log-out, on any signed-out re-check, and before a patient leaves for My care. |
| priv-2, mycare-bfcache-stale | medium | A page restored from memory showed the last record until the re-check answered; log-out kept the records list and the name. | Fixed: a restore shows the loading state first; sign-out clears the record, records, month, name and sheet. |
| mycare-focus-mark, a11y-2 | medium | After Mark, Undo or Remove, focus fell to the page; "Taken at" was in an inert subtree. | Fixed: focus moves to the dose's other control (Undo carries "Taken at" as its description), or to Add after Remove. |
| acc-login-code-1 | medium | After code_needed, a refused log-in re-sent a spent code. | Fixed: a refused log-in with a code clears it and sends a new one (resent says so). |
| a11y-1 | medium | The pinned Next could cover a focused field or the error line. | Fixed: scroll padding while Next is pinned, as for Check's Next bar; the error line scrolls into view. |
| mycare-race-1, priv-3 | medium → low | An older answer could replace a newer one, or bring the record back after log-out. | Fixed: each answer must be the newest of its kind and from the same session. |
| mycare-401-secondary | medium → low | A 401 or 403 on the month or the records showed "check your connection". | Fixed: 401 is the signed-out state, 403 the record's own answer. |
| a11y-3 | low | A fresh signed-out visit pulled focus to the heading. | Fixed: only after the person's own action. |
| sheet-focus-fallback | low | A save that redrew the opener away lost focus. | Fixed: focus goes to the page heading when it is lost after the redraw. |
| mycare-remove-stale-today | low | Remove after Manila's midnight kept failing. | Fixed: a 422 reloads the record and tries once more with its today. |
| mycare-remove-copy | low | A failed Remove showed W1's sheet line. | Changed to W2's line (eMark): the lead's call (16:55:27, 23 November). W1 says what was typed is still there, which a Remove has no form for; W2 is approved wording, so no new copy. |
| acc-resend-busy-1 | low | A double tap on Send a new code sent two. | Fixed: busy guards both. |
| acc-needcode-phone-1 | low | The code field stayed for another number. | Fixed: changing the number drops it. |
| acc-signup-code-lost-1 | low | Going back from a refusal asked for a new sign-up code. | Fixed: the same number keeps its unspent code. |
| acc-t12-test-1, test-1 | low | The T12 test couldn't fail: Playwright's Chromium keeps no pages in memory. | Fixed: a test sends the browser's restore event on both pages. |
| e2e-error-not-asserted, test-2 | low | The refused-save test didn't check the error. | Fixed: it checks eSave's text and that it is in view. |
| e2e-axe-not-every-sheet, test-3 | low | axe ran on 7 of 9 sheets. | Fixed: the result and medicine sheets too. |
| unit-strip-states-missing | low | The stage strip's states had no test. | Fixed: `stripSteps` in format.ts, unit-tested, D3 included. |
| acc-phonetaken-switch-1 | low | Step 2 has no Log in control for phone_taken. | Refuted. |
| priv-4 | low | Care files in the runtime cache. | Refuted. |
