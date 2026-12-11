# V1.4.0: My care in the calm colours, on the test version, 9 December 2026

The lead's record of the V1.4.0 release: the owner's decisions, what shipped, the evidence, and the way back.
- **Not proven on Safari or iPhone.** The release went out worded that way, and the owner's yes covered it. See "Evidence".
- **Times** are the Mac's clock, Philippine time.

## The owner's decisions

- **MC39** (8 Dec 2026, Acc Admin's card at about 19:10): "Calm colours in My care", for the boss's showing on 9 Dec. Colours only.
- **"Yes, both"** (9 Dec 2026, typed in Acc Admin's chat at about 04:33):
  - the push and the test version's redeploy of V1.4.0 at 191ec17, worded "not proven on Safari/iPhone", with the chip commit (5b81b5e) named as the owner's to drop;
  - the same yes deployed the chatbot proof, switched off (V43, on `main`'s line).

## What shipped

`build/18-my-care` moved from 68d37f3 (V1.2.0) to 191ec17, a fast-forward of 7 commits, one of them a merge:
- **f34db62** merges the calm colours (44f40a0, `build/19-calm-colours`, V38) into My care at V1.2.0.
- **The builder's commits after it:**
  - 5e18756: the browser bar takes V41's values, as on the website;
  - bb5d413: My care's page titles take `--title` (V38, Q10);
  - b86f4ed: My care's sheets take calm's sheet fill;
  - 5c72fc2: in dark mode, a selected segment takes V17's fill;
  - 5b81b5e: in dark mode, My patients' chosen filter takes the same fill. It's the one place V1.4.0 departs from calm's own rule, and the owner can drop it.
- **The lead's docs commit,** 191ec17: MC39 and MC36 in `docs/decisions.md`, and `_handoff/JR-RESUME.md`.
- **Colours only:** `src/content`, `worker/` and `migrations/` are as at V1.2.0. The merge's other code changes are V38's map marker colours and comments.

## Evidence

- **The builder, at 5b81b5e:**
  - unit: 69 files, 4,230 tests passed; `check`: 0 errors; the build;
  - the care set on Chromium (5 files) and on `care-pixel`;
  - the 12 colour test files on Chromium;
  - `dark.spec.ts` on WebKit.
- **In dark,** the care set passed apart from 6 failures with one cause: the opened patient's row shows its TB-red "check" status and reason at 4.15:1, under 4.5:1. The same 6 fail at V1.2.0, where it's 3.96:1, so none is new.
- **The lead, at 191ec17:**
  - the full unit suite: 69 files, 4,230 tests passed;
  - the builder's report, the screens (made-up people only) and the cascade around the two new dark rules.
- **Not proven on Safari or iPhone:**
  - the memory guard stopped the builder's `care.spec.ts` on desktop WebKit six times, each after about 24 tests, with none failing;
  - the lead's later runs, file by file, passed `care.spec.ts` on `care-iphone` (WebKit with iPhone 13 emulation, not a real phone): 5 of 5, at 02:15;
  - the rest never completed on WebKit: patients on iPhone, and care, patients, idle, correct and worst on desktop Safari. In the lead's runs they never started, because the Mac's memory didn't come back down to what the runs wait for before their deadline, 07:45;
  - why the risk is low: the change is colours only (CSS values, the theme-color metas and the map markers), no care test checks a colour, and the colour file passed on WebKit. That isn't proof.
- **The scan:** Acc Admin scanned the 7 commits before the push: one identity, the same as `main`'s, and no tracked files under `deploy/`.

## The release

- **The push,** by Acc Admin at 04:34:31 to 04:34:35: `build/18-my-care` 68d37f3 to 191ec17, by exact SHA, fast-forward only. The lead's `ls-remote` at 04:35:47 agreed, with `main` at 0636d6f.
- **The redeploy,** as `docs/RUNBOOK.md` section 4 says, live at 05:07:54: Worker version df166091. The asset upload retried twice, then finished.
- **Checked by the lead at 05:09, signed out:**
  - the deployed SHA is 191ec17;
  - `/api/v1/health` answers HTTP/2 200 with `no-store` and `nosniff`, and no CORS header;
  - the account page answers 200;
  - My care loads the same bundles as the lead's own build of 191ec17, and My care's and My patients' scripts answer 200.
- **Tagged** `v1.4.0` (annotated) on 191ec17 at 05:09:53, on the lead's Mac. It is pushed to GitHub with this record.

## Known, not blocking

For the owner, after the showing:
- in dark, on the opened patient's row (wide screens): TB red at 4.15:1 and the week's teal dots at 2.40:1. The row's tint is about 1.2:1 against the list in light and 1.4:1 in dark;
- whether the missed-dose rings, "Needs a check-in" and its reason stay TB red, or take a neutral ring;
- the chip commit, which the owner can drop;
- the chosen filter's chip has no forced-colours rule. That's older than V1.4.0.

And the Safari and iPhone runs above, once the Mac has room.

## The way back

- A redeploy of 68d37f3 (V1.2.0), as `docs/RUNBOOK.md` section 4 says. No migration lies between them, so the database needs nothing.
- `build/18-my-care` doesn't move back by itself. Whether to revert it is the owner's call.

## Docs changed with this record

- `docs/decisions.md` (MC38, and the lead's notes on MC11 and MC13)
- `docs/HANDOVER.md` (pushing doesn't deploy, "Rolling back" and the versions table)
- `docs/RUNBOOK.md` (section 4: each release's way back)
- `_handoff/JR-RESUME.md`
