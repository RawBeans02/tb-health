# The chatbot proof (quote mode)

A separate Cloudflare Worker, `tbph-chat-demo`, for decision V42. An AI picks which approved passage answers a question, or "none", and the Worker prints that passage's own text. The model's words never reach the page. It runs on made-up questions only, at an unlisted workers.dev address, with a kill switch. It isn't part of the site or My care.

## Run it (Node 22.23.4, `nvm use`)
- `npm ci` installs the dependencies (here in `chat/` only).
- `npm test` runs `tsc`, then the tests. They need no key and no network: they call the Worker's handler directly, and the Claude tests use a fake `fetch`.
- `npm run passages` rebuilds `passages.json` and `src/site-lines.json` from the site's `learn.ts`, `chrome.ts` and `about.ts`.
- `npx wrangler dev --var CHAT_ENABLED:on` runs the page locally with the stub. Stop it when you're done.
- Scoring:
  - `node eval/score.mjs --in-process` scores the stub, in process.
  - `--url http://127.0.0.1:8787` scores a running `wrangler dev`.
  - `--url <the Worker's address> --paid-ok` scores the deployed Worker. Claude costs money, so that needs the flag, and at most 3 runs a day are allowed. The key stays in the Worker.

## How it works
| Path | What |
| --- | --- |
| `GET /`, `GET /fil` | The page, in English or Filipino. |
| `POST /api/ask` | `{"question": "...", "lang": "en" \| "fil"}` gives `{"status":"answer","passage_id","lang","text"}`, or `{"status":"none",...}` with the "none" line. Other statuses: `off` (503), `error` (503), `too_long` and `invalid` (400). |
| `POST /`, `POST /fil` | The same as `/api/ask` for the form when its script doesn't run. The form posts, so a question never goes in a URL. |
| `GET /health` | `{"ok":true,"enabled":...,"provider":"claude"\|"stub","passages":29,"build":"<BUILD_SHA>"}`. |

- **The switch:** the `CHAT_ENABLED` secret. `on` is on. Anything else, or no secret, is off: the page says so, and the endpoint returns 503 without calling the provider.
- **The provider:** Claude (`claude-opus-5-5`) when the `ANTHROPIC_API_KEY` secret is set. Otherwise the keyword stub answers, and the page shows the stand-in note.
- **What the model sees:** the instructions (`src/instructions.ts`, for review), the 29 passages (ID, English and Filipino) and the one question. Nothing else: no history and no web search.
- **What it returns:** JSON that must be one passage ID or `none`. Anything else becomes "none".

| File | What |
| --- | --- |
| `src/copy.ts` | Every new line on the page. The Filipino is the builder's draft, FIL-REVIEW. |
| `src/site-lines.json` | The site's 911 line, short disclaimer and labels, verbatim. Generated. |
| `passages.json` | The passages: L1 to L5, L7 to L9, and the nine myths. L6, REVIEW and VERIFY strings, and Check are left out. Generated. |
| `eval/testset.json` | Made-up questions with their expected passage IDs, or "none". |
| `eval/results/` | One file per scoring run: IDs and outcomes, not questions or addresses. |

## Privacy (RA 10173)
- Questions come by POST only. They're never logged, stored, cached or put in a URL.
- No cookies, no outside scripts or fonts, and `Cache-Control: no-store` on every response.
- `wrangler.toml` turns logs and observability off and has no bindings.
- No key goes in any file, `.dev.vars` or chat window. The owner sets it as a secret from their own terminal.
