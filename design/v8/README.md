# TB PH design v3 with My care: handoff for Claude Code

Version `tbph-2026-11-18d` (the `VERSION` in `sw.js`), exported from the Claude Design project on 18 November 2026.
This is the latest copy. It replaces `TB-PH-design-v3-my-care.zip`, which lacks one fix in `tbph-sheet.js`.

## What these files are
**Design references built in HTML.** They are working prototypes that show the intended look, copy and behaviour. They are not production code to ship.
The task is to recreate them in the existing codebase (the Astro site in `tb-health`, with its components, islands and `src/styles/tokens.css`), using its patterns.
Do not port `support.js`. It is only the prototype runtime.

**Fidelity: high.** Colours, type, spacing, states and copy are final unless marked [REVIEW], [VERIFY] or FIL-REVIEW.

## Where it goes
Unzip into the repo's `design/v8/`, as step 1 of the build plan says. Earlier design folders in the repo stay as they are.
The v6 `prototype/` and `pipeline/` folders are already in the repo and are not repeated here.

## Read in this order
1. **`HANDOFF.md`**: the running change log, oldest first. Everything from "Design v2 (16 Nov 2026)" to the end is new in this drop. The sections up to "v9 (10 Nov 2026)" came with earlier drops; read them too if the repo doesn't have them. The ones that matter most:
   - "Design v3 (17 Nov 2026)": colours, atmosphere, glass classes, the Home hero, the My care pages, sheets and states.
   - "18 Nov 2026: The data gets its phone tab back": five tabs and the two breakpoints (1140px in English, 1240px in Filipino).
   - "My care additions (18 Nov 2026)", ending with "Fixes after an independent check".
2. **`design_handoff_tb_ph/reference/my-care-build-plan.md`**: the plan for accounts and records on Cloudflare, the owner's nine open decisions, and the prompt for phase A at the end. Phase A is a written plan only: no code that stores data, and no real patient data in the alpha.
3. **`design_handoff_tb_ph/README.md`**: the v6 spec for the public pages (tokens, components, planner logic). It is still right for structure and logic. Where it differs from `HANDOFF.md` (tab bar, breakpoints, accounts, glass, card shadows, file paths), `HANDOFF.md` wins.
4. **`design_handoff_tb_ph/reference/content-and-data-pack.md`**: the copy baseline for the public pages. Strings added since then are listed in `HANDOFF.md` under each section, in English and Filipino.

## What is in this drop
| Area | Files | Notes |
|---|---|---|
| Tokens, themes, glass, depth, motion, My care classes | `theme.css` | The default theme is the live palette, and its light values match `src/styles/tokens.css`. The other five themes and the header's theme switch are for design review only. Don't ship the switch. |
| Home hero | `Home.dc.html`, `icons/lungs-v3.webp` | New layout on the live colours. |
| Header, five-tab bar, footer | `SiteHeader.dc.html`, `SiteFooter.dc.html` | Tabs: Find care, Check, Learn, Data, My care. |
| Sign up and log in | `Account.dc.html` | Preview only. |
| My care (patient) | `MyCare.dc.html` | Preview with sample data. |
| My patients (health worker) | `Doctor.dc.html` | Preview with sample data. |
| Rules to port | `tbph-care.js` | Doses for a date, the month view, treatment progress, the "needs a check-in" rule, sharing, feelings, weights, questions, household and check-ins. Also holds the sample data. |
| Sheets | `tbph-sheet.js`, `.tb-sheet-*` in `theme.css` | Bottom sheet on phones, centred card from 720px. |
| QR code | `tbph-qr.js` | A placeholder drawing. Use a maintained library. |
| Learn, Data | `Learn.dc.html`, `Data.dc.html`, `DotStory.dc.html` | Display-size titles. Otherwise as in Design v2. |
| Places, Place, Check, About, Install, 404 | their `.dc.html` files | Layouts as in Design v2. Design v3 added card depth only. |
| Phone app | `sw.js`, `pwa.js`, `manifest.webmanifest`, `icons/` | The service worker does not precache the three My care pages, on purpose. |

For reference only: `Home v3.dc.html`, `Color Directions.dc.html`, `Design System.dc.html`, `Themes v2.dc.html`, `references/` (the stakeholders' three reference images) and `notes/` (the designer's working notes).

## How the prototype files are built
- Each page is one `*.dc.html` file. The markup is inside `<x-dc>` and uses `{{ name }}` placeholders, `<sc-if value>` (conditional) and `<sc-for list as>` (loop). `<dc-import name="SiteHeader">` mounts the sibling file `SiteHeader.dc.html`.
- Behaviour is in the `<script type="text/x-dc">` at the bottom: a React-style class whose `renderVals()` returns every value the markup uses. All copy, in English and Filipino, lives in that class.
- The three My care pages are styled with classes from `theme.css` (`.c-*`, `.tb-sheet-*`, `.tb-glass`, `.tb-bar`, `.tb-float`) on the `--tb-*` tokens. The older pages use inline styles on the same tokens.

To view, serve the folder over HTTP with an internet connection (fonts and React come from CDNs):
```
cd design/v8 && python3 -m http.server 8080
# open http://localhost:8080/Home.dc.html
```
My care needs a sign-in first. Open `Account.dc.html` and sign up as a patient or as a health worker. In this test version an 11-digit mobile number, any 6 digits as the texted code, and any invitation code are accepted. Sample records are kept in the browser (`localStorage`, key `tbph-care-demo-v4`) and nothing is sent anywhere.

Review switches that are not product features: the header's theme switch, `view` on `MyCare` and `Doctor` (live, loading, error, empty) and `demo` on `Home`.

## Rules that must survive the port
- **No real patient data in the alpha.** Every signed-in page keeps the banner "Test version: don't enter real health information." The banner ships in the alpha; it is not a prototype switch.
- **The app records; it does not prescribe.** No dose advice, and no interpretation of complaints or results.
- **"Needs a check-in"** is raised by two missed days in the last seven, or by a flagged complaint in the last three days, and a check-in logged afterwards clears it. The prototype compares dates. The build must store a time with every complaint and check-in and compare times.
- **No silent changes.** When an entry can't be right, the form says so and keeps what the person typed.
- **Household:** counts only. Never names or details of other people.
- **The service worker never caches API responses or signed-in pages.** Logging out clears anything stored on the device.
- **Every signed-in page keeps the emergency line:** call 911.

## Still open
- The owner's decisions 1 to 9 in the build plan. Decisions 1 to 6 block phase B.
- Clinical review by the consulting doctor: the complaint list, which two complaints are flagged, the two guidance lines, the check-in rule and the reasons for a missed dose. All are marked [REVIEW] in `HANDOFF.md`.
- Filipino review: every string marked FIL-REVIEW, including the tab labels Hanapin, Suriin, Alamin, Datos and Aking gamutan.
- The site's "no accounts" privacy text on About must change before accounts ship.
- Not done in design: Places, Place, Check, About, Install and 404 keep their Design v2 layouts. No real-device or screen-reader pass yet.
