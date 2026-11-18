// The width from which the header shows the full nav and the phone tab bar goes, by language
// (HANDOFF.md, "18 Nov 2026": 1140px in English, 1240px in Filipino, whose labels are longer).
// The same two numbers set the footer spacer, Check's pinned Next, the page's bottom scroll
// padding and the dot story's bottom allowance, so the tab bar never covers them. The CSS has
// them in em, at 16px each (1140px = 71.25em), so a larger default text size moves them too
// (audit B2). One source: tests/unit/breakpoints.test.ts holds every place that uses them to it.
export const NAV_WIDE = { en: 1140, fil: 1240 } as const;
