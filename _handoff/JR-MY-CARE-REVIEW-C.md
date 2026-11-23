# My care, phase C: review of C6 (bbc1b6b)

A read-only review of the form sheet, the care CSS and the test edits: three reviewers (behaviour, CSS, accessibility and tests), then an adversarial verifier for each reviewer's findings. 14 findings: 12 confirmed, 1 refuted, 1 confirmed but already fixed by a later slice. Two pairs were the same finding found twice. Status is after commit "C6 review fixes".

| Id | Severity | Finding | Status |
|---|---|---|---|
| care-1, care-css-focus-1 | medium | A pick row's focus ring is clipped by the list's `overflow: hidden`. | Fixed: `.c-opt:focus-visible { outline-offset: -3px }`, as ui.css's link rows. |
| care-2, care-css-forced-1 | medium | In forced colours the segmented switch's chosen state, the pick boxes, the stage strip, the month's taken days, the dose mark and the bars lose their mark (audit B11's defect). | Fixed: system colours in care.css's forced-colours block, as global.css does. |
| care-3 | medium | The sheet head's grid lets a long title squeeze Cancel and Save at 320px. It is theme.css's own grid. | **Open, for the lead and owner:** a design change. |
| care-4 | low | From 45em the card keeps the phone's safe-area side padding. | Fixed: theme.css's card padding in the 45em block. |
| care-5, care-css-px-1 | low | Some care text sizes were fixed px (audit B2). | Fixed: `max(px, rem)`; the fixed date block and the banner's ! keep px, with a comment. |
| care-pages-1 | medium → low | The "only way in" guard missed a public island importing `./care/…`. | Already fixed in C7 (9549bdd): the pattern matches any `care/<name>.tsx` import. |
| sheet-alert-1 | medium | The sheet's error line could sit off-screen, and the same error twice wasn't read out again (audit B3). | Fixed: keyed per failed try and scrolled into view; the account page's error line is keyed per try too. |
| picklist-keys-1 | low | The radio list had no arrow keys and a Tab stop per row. | Fixed: one Tab stop (the chosen row or the first), and the arrow keys move and choose. |
| sheet-trap-1 | low | The Tab trap counted the title as a stop. | Fixed: tabbable elements only, and Tab from the title goes to the first or last. |
| sheet-1 | low | A save that closes the sheet during a drag left it under the finger. | Fixed: the closing effect lets go of the drag, and a move after a close is ignored. |
| sheet-2 | low | A key swap while the last sheet closes. | Refuted: the inert page and the scrim mean nothing can open a sheet then. |
