// My care's tab and nav label, kept apart from chrome.ts, which ships whole in every page's in-place JSON (B12).
// Generated from the design's own copy literals and checked string by string against them by
// tests/unit/parity.test.ts. Every English string carries [REVIEW] (MY-CARE-PLAN 12, C7: every
// line of My care's copy); every Filipino one FIL-REVIEW (HANDOFF.md; ui() adds it). Empty owner
// slots are the strings no source provides (plan's phase C list, W1 to W34): the builder writes
// none of them, and the release gate counts them in a care build only.
import { ui } from './types.ts';

export const careChrome = {
  nav_care: ui("My care", "Aking gamutan", 'SiteHeader.dc.html', ['REVIEW']),
  tab_care: ui("My care", "Aking gamutan", 'SiteHeader.dc.html', ['REVIEW']),
};
