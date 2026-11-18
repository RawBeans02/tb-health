# Prompt for Claude Design: TB PH design v3

## How to use
1. In Claude Design, open a project and upload `TB-PH-design-v2.zip`. Tell it the zip is the source of truth.
2. If you still have them, add your design skills and `ultimate_build_source_of_truth.md` to the project.
3. Paste everything under the line.

---

Continue the TB PH design from the uploaded `TB-PH-design-v2.zip`. TB PH is a bilingual (English and Filipino) TB care site for the Philippines, and it is becoming a phone app.

Read `HANDOFF.md` first, especially three sections: "Design v2", the theme notes after it, and "My care preview".

**Stakeholder verdict: 9 out of 10.**
- Keep the UX.
- Keep the glass and the Apple-style structure.
- They want:
  - a stronger look that leans toward three reference designs
  - fewer words
  - smoother motion
  - the new accounts feature, "My care", brought to the same level of craft

## What exists (don't rebuild it)
- **Pages:**
  - Home (the route planner), Places, Place and Check
  - Learn, with seven figures
  - Data, with the dot story and 20 charts
  - About, Install and 404
  - the new Account, MyCare and Doctor
- **`theme.css`:**
  - It holds six themes behind one switch in the header: `sky` (the default), `slate`, `kr`, `us`, `jp` and `v1`.
  - Each has light and dark values.
  - Every colour runs through `--tb-*` tokens, including title, location dot, text on the action colour, page atmosphere and map atmosphere.
  - `Themes v2.dc.html` previews all six.
- **Shared logic:** `tbph-core.js` (the planner) and `tbph-care.js` (My care sample data and rules).

## The references (in `references/`)
1. **`1-slate-blue-glass-lime.png`:** a slate-blue atmosphere with a soft light bloom, frosted glass panels, off-white type and one lime call to action. A large sculptural heart is the hero, with very large type behind it.
2. **`2-bright-grey-electric-blue.png`:** bright grey-white with electric blue, a very large grotesk headline, and 3D objects sitting in soft rounded cards.
3. **`3-sky-blue-navy-white-cards.png`:** a sky-blue gradient, navy headings, white cards and floating glass badges.

Lean toward them a little. Borrow their atmosphere, depth, scale and single confident accent. Don't copy their layouts, photos, logos or wording.

## Job 1: settle the look
- **One finished direction:** start from `sky` for light mode and `slate` for dark mode, and refine both into one finished direction. Work on:
  - the gradient and bloom
  - the glass (edge highlight, blur, tint)
  - hairlines
  - card depth
  - spacing rhythm

  Keep the other four themes working.
- **Home hero:** give Home a hero presence without hurting the planner. TB's equivalent of the heart in the references is a pair of lungs.
  - Design a soft, sculptural lungs object, in ceramic white or frosted glass, lit from above.
  - It lives in the Home backdrop, with the route line passing it.
  - Make it large on desktop and small or cropped on phones.
  - It is decorative, so mark it `aria-hidden`, and keep it light enough not to slow the page.
- **Scale:** give Home, Learn and Data one very large, calm headline moment each. Keep Atkinson Hyperlegible Next, and try a weight between regular and bold at display sizes if the family's middle weights are available.
- **Glass badges:** at most two floating glass badges on Home, and only with facts from `data/`, such as the number of clinics. Use none if they crowd a phone.
- **Meaning stays the same:** titles are ink. Red appears only on urgent screens, errors and illness data. Each screen has one solid action button.

## Job 2: bring My care to the same level
`Account.dc.html`, `MyCare.dc.html` and `Doctor.dc.html` are functional previews. Keep their behaviour and data rules. Raise the craft, and design what's missing.

- **Sign-up:**
  - short steps: who you are, mobile number, code, PIN
  - a plain consent screen
  - a visible banner: "Test version: don't enter real health information."
- **My care:** today's medicines are the hero, because marking them is the one thing people do every day. Add:
  - a month view of taken and missed days
  - the stage strip and the next visit
  - add forms as bottom sheets on phones
  - sharing by code or QR
  - a reminder-time control
  - empty, loading and error states
- **My patients:** a denser list with a "needs a check-in" filter, and a two-pane layout on desktop.
- **Platform conventions:** these screens will become Android and iOS apps, so follow the tab bar, sheets and large titles.
- **Limits:** the app records; it does not prescribe. No dose suggestions, no interpretation of results, and sample data only.

## Job 3: fewer words, smoother motion
- **Words:** keep cutting helper text and subtitles wherever the design can carry the meaning. Never reword medical content; flag it instead.
- **Motion:** review it on:
  - marking a dose as taken
  - the route draw-in
  - sheets
  - the theme change
  - page transitions

  Animate only transform and opacity, and switch everything off under reduced motion.

## Rules
- **Colour:** only through `--tb-*` tokens, in every theme, light and dark.
- **Contrast:** text passes WCAG AA. Report the contrast of any new colour pair.
- **Language:** every string exists in English and Filipino, nothing truncates at 320px, and there are no em dashes in copy.
- **Data:** every number comes from `data/`, and there are no new medical claims.
- **Structure:** keep the file names and the header theme switch.
- **New pages:** follow the My care pages, with classes built on the tokens and hover limited to mouse devices.

## Deliver
- The updated pages and `theme.css`.
- A "Design v3" section in `HANDOFF.md` covering what changed, which theme you recommend and why, and open questions.
- A list of every new or changed string in English and Filipino, flagged for review.
- Screenshots at 390 and 1280px, in light and dark.
