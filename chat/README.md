# The chatbot proof (quote mode)

A separate Cloudflare Worker, `tbph-chat-demo`, for decision V42. An AI picks which approved passage answers a question, or "none", and the Worker prints that passage's own text. The model's words never reach the page. It runs on made-up questions only, at an unlisted workers.dev address, with a kill switch. It isn't part of the site or My care.

## Run it (Node 22.23.4, `nvm use`)
- `npm ci` installs the dependencies (here in `chat/` only).
- `npm test` runs `tsc`, then the tests. They need no key and no network: they call the Worker's handler directly, and the Claude tests use a fake `fetch`.
- `npm run passages` rebuilds `passages.json` and `src/site-lines.json` from the site's `learn.ts`, `chrome.ts` and `about.ts`.
- `npx wrangler dev --var CHAT_ENABLED:score` runs the page locally with the stub, without the daily limit. Stop it when you're done.
  - To try the daily limit locally, put `CHAT_ENABLED=on` and a made-up `VISITOR_KEY` of 32 or more characters in a git-ignored `.dev.vars`, and trash the file afterwards. `wrangler dev` runs the Durable Object locally.
- Scoring:
  - `node eval/score.mjs --in-process` scores the stub, in process (switch `score`).
  - `--url http://127.0.0.1:8787` scores a running `wrangler dev` in `score` mode.
  - `--url <the Worker's address> --paid-ok` scores the deployed Worker. Claude costs money, so that needs the flag, and at most 3 runs a day are allowed. The key stays in the Worker.
  - A full run needs the switch at `score`: with `on`, the scorer sends at most 20 questions (such as `--limit 3`) and refuses more. Switch off right after.

## How it works
| Path | What |
| --- | --- |
| `GET /`, `GET /fil` | The page, in English or Filipino. |
| `POST /api/ask` | `{"question": "...", "lang": "en" \| "fil"}` gives `{"status":"answer","passage_id","lang","text"}`, or `{"status":"none",...}` with the "none" line. Other statuses: `off` (503), `error` (503), `daily_limit` (429), `too_long` and `invalid` (400). An error, and a "none" that came from a stop, add `reason` (see below). |
| `POST /`, `POST /fil` | The same as `/api/ask` for the form when its script doesn't run. The form posts, so a question never goes in a URL. |
| `GET /health` | `{"ok":true,"enabled":...,"mode":"off"\|"on"\|"score","daily_limit":"ready"\|"missing","provider":"claude"\|"stub","passages":29,"build":"<BUILD_SHA>"}`. |

- **The switch:** the `CHAT_ENABLED` secret.
  - `on` is on, with the daily limit (see below).
  - `score` is on **without** the daily limit (see below).
  - Anything else, or no secret, is off: the page says so, and the endpoint returns 503 without calling the provider.
  - `enabled` in `/health` says whether it answers. `mode` is the switch, and `daily_limit` says whether `VISITOR_KEY` and the binding are there.
- **The provider:** Claude (`claude-opus-5-5`) when the `ANTHROPIC_API_KEY` secret is set. Otherwise the keyword stub answers, and the page shows the stand-in note.
- **What the model sees:** the instructions (`src/instructions.ts`, for review), the 29 passages (ID, English and Filipino) and the one question. Nothing else: no history and no web search.
- **What it returns:** JSON that must be one passage ID or `none`. Anything else becomes "none", with the reason `unreadable`.

## Daily limit
Decision V42 limits each visitor to 20 questions a day. The 21st gets HTTP 429 `{"status":"daily_limit"}`, and the page and the no-script form say "You've asked 20 questions today. That's the limit for one day. Try again tomorrow." The provider is never called for it.

- **What's stored:** one table in one SQLite-backed Durable Object (`DailyLimit`, bound as `DAILY_LIMIT`), with three columns: the day, the visitor and a count.
  - **The day** is the date in Manila (UTC+8).
  - **The visitor** is an HMAC-SHA-256 of `<day>|<address>`, keyed with the `VISITOR_KEY` secret. The address is `CF-Connecting-IP`, and for IPv6 only its first 64 bits, so one device can't step around the limit. Requests without a readable address share one count.
  - Nothing else: no question text, no address, no user agent and no time of day.
- **For how long:** a row lives only for its day. Before each count, every row of an earlier day is deleted. An alarm just after Manila midnight (00:01) deletes them too, so they go even when no question comes after, for example when the switch is off. If that clean-up fails, it's tried again an hour later. The digest changes with the day, so one day's count can't be linked to the next.
  - **For the privacy officer:** Cloudflare keeps 30 days of point-in-time history for every SQLite-backed Durable Object ("restore a Durable Object's embedded SQLite database to any point in time in the past 30 days", its SQLite storage API page). A deleted row can be brought back within that time, but only by code deployed into the object, which this code never does. The page names no way to turn the history off or shorten it. A restored row still holds only a day, a digest and a count.
- **Why:** V42's "20 questions per visitor per day". Under RA 10173 the least data serves: a keyed digest counts a visitor without keeping who they are or what they asked.
- **What counts:** only a question that's about to go to the provider (the stub or Claude). Being switched off, a foreign origin, a body that's too big, and `invalid` or `too_long` never count. A provider error does count, since the question was sent.
- **If something is missing:** with the switch at `on`, a `VISITOR_KEY` shorter than 32 characters or a missing binding answers exactly as when switched off (503 `off`), so no question reaches a provider uncounted. If the counter itself fails, the question gets 503 `error` (reason `other`), and the provider isn't called.
- **`score` mode is on without the limit.** Use it only for a scoring run or a supervised group test. People on one network share one address, so in `on` mode they share one limit. **Switch off right after.**
- **The deploy must set `VISITOR_KEY`** to a long random value that nobody needs to see or keep, before the switch goes to `on`. Changing it starts every visitor's count for the day again at 0.

## Reasons (`/api/ask` JSON only)
The page and the no-script form show the same lines whatever the reason. Only the JSON carries it, and the reason is the only detail: never the provider's message, status code or request ID. An error is always a 503, `{"status":"error","reason":"..."}`.

| Reason | When | Check first |
| --- | --- | --- |
| `key` | Claude answered 401 or 403. | The `ANTHROPIC_API_KEY` secret: set, current, not revoked. |
| `request` | Claude answered 400, 404, 413 or 422. **A 400 is also "no credit" and "spend limit reached".** | **The Console first:** credit balance and spend limits. Only then the code. |
| `limit` | Claude answered 429. Anthropic's error reference says the monthly spend cap of a usage tier comes as a 429 too. | The Console's limits and spend, then slow down (`--delay`). |
| `busy` | Claude answered 5xx, 529 (overloaded) included. | Wait and try again. Anthropic's status page. |
| `timeout` | No answer within 25 s (the SDK tries twice). | Wait and try again. |
| `network` | No connection to the API. | The Worker's network; Anthropic's status page. |
| `other` | Anything else, such as a 402 or a reply the SDK couldn't read. Anthropic's error reference lists billing problems as a 402, which shows here. | **The Console first** (billing), then the code. |

A "none" with a reason came from a stop, not a pick. The scorer counts it as a miss, apart from the others:

| Reason | When |
| --- | --- |
| `refusal` | The model declined (stop reason `refusal`, after the server-side fallback). |
| `cut_off` | Any other stop that isn't `end_turn`, such as `max_tokens`. |
| `unreadable` | The reply ended normally but isn't a passage ID or `none`. |

| File | What |
| --- | --- |
| `src/copy.ts` | Every new line on the page. The Filipino is the builder's draft, FIL-REVIEW, except the daily-limit line, which is the lead's in both languages. |
| `src/limit.ts` | The daily limit: the Manila day, the address's /64, the digest and the `DailyLimit` Durable Object. |
| `src/site-lines.json` | The site's 911 line, short disclaimer and labels, verbatim. Generated. |
| `passages.json` | The passages: L1 to L5, L7 to L9, and the nine myths. L6, REVIEW and VERIFY strings, and Check are left out. Generated. |
| `eval/testset.json` | Made-up questions with their expected passage IDs, or "none". |
| `eval/results/` | One file per scoring run: IDs, outcomes, each reply's status and reason; not questions or addresses. |

## Privacy (RA 10173)
- Questions come by POST only. They're never logged, stored, cached or put in a URL.
- The daily limit stores a Manila day, a keyed digest of the address and a count, for that day only (see "Daily limit").
- No cookies, no outside scripts or fonts, and `Cache-Control: no-store` on every response.
- `wrangler.toml` turns logs and observability off and has one binding: the daily limit's Durable Object.
- No key goes in any file, `.dev.vars` or chat window. The owner sets it as a secret from their own terminal. The one exception is a made-up `VISITOR_KEY` for a local run, in a git-ignored `.dev.vars` that's trashed afterwards.
