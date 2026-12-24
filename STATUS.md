# lab-web: status (2026-12-06)

## v2 (2026-12-24, local branch `v2`, not pushed, not deployed)

The live site is still `main`. v2 answers a strict review; the list of what was wrong is in `evidence/v2/defects-before.txt`.

| Finding | What v2 does |
|---|---|
| Models cut off or too tight | the camera distance comes from the measured outline of each model through all its steps (`src/viewer/framing.ts`), minus what the buttons cover; it steps back while a visitor turns the model if it would be cut off |
| Engine wrong or unclear | one crank angle places crank, rod, piston, both camshafts, valves, springs, spark and gas (`src/models/engine-math.ts`); cut-open model; each step plays its stroke slowly; a bar turns the crank by hand |
| "Checked by hand against standard references" | gone everywhere; the page has a block "How the six were checked, exactly"; sources with quotes in `FACTCHECK.md` |
| Found on the way: lock | two of five driver pins did not cross the shear line, and the key ran through the pins; now the pins ride on the key's edge and the plug turns only when all five splits line up |
| Found on the way: rest | faded parts are pale solids instead of 14 % ghosts; heat pump, dam and greenhouse have drawn shapes; arrowheads show direction; "a few cents per scene" and "works on phones" were not measured and are gone; on a phone the model, the step text and Back/Next share the first screen |

Checked: `npm test` 90 passed; `npm run verify` 92 passed, 0 failed (headless Chrome, 11 window sizes from 320x568 to 2560x1080, every scene
turned all the way round).

Speed against `main`, headless Chrome on this Mac, two runs, each a median of 3 (the second on the final build with the Mac under heavy load
from other work, so read the direction, not the digits):

| | main | v2 |
|---|---|---|
| step text on screen, laptop | 148-216 ms | 76-124 ms |
| step text on screen, processor slowed 4 times | 372-620 ms | 152-264 ms |
| engine: first picture, laptop | 184-295 ms | 349-563 ms |
| engine: first picture, slowed 4 times | 618-810 ms | 1110-1240 ms |
| dam: first picture, laptop / slowed | 220-243 / 556-781 ms | 265-271 / 721-838 ms |
| all six gallery pictures, laptop / slowed | 840-1060 / 2945-3431 ms | 1367-1433 / 3823-4097 ms |
| frames per second | 60 | 60 |
| engine: work per frame, laptop / slowed | 0.7-0.8 / 3.5-3.7 ms | 1.5-2.0 / 6.1-6.4 ms |
| code to download (gzip) | 160 KB | 193 KB |

So the text comes sooner, but the engine's picture and the gallery come later than on `main`. That is the price of the real shapes; it is not solved.

Not checked: Safari, Firefox, a real phone, a real generation with a key; nobody outside has read the texts; the 90% efficiency of
hydropower was seen only in search summaries.

To publish (needs the user's yes): merge `v2` into `main` and push; the push deploys by itself. The new page says openly that an AI wrote and checked
the texts: the user should know that line before it goes live.


Product #2 of the products track (P1). Browser version of Concept Lab. Working name **Cutaway** (one constant in `src/brand.ts`; name options in `LAUNCH.md`).
Repo: this folder is its own git repo (branch `main`, MIT), no remote yet. Nothing is deployed, no domain, no account, nothing posted.

## What runs (built and driven in headless Chrome on 2026-12-06)

| Part | State |
|---|---|
| three.js viewer for `conceptlab/1` | all 40-part scenes render: boxes, spheres, cylinders, cones, rotations, opacity, spin/pulse/bob, flows with moving dots, moves that glide and reset on Back, dimming of non-highlighted parts |
| Step panel | title, text, step counter and progress bar, flow chips, Back/Next, step dots, arrow keys, "In this step" part chips, all-parts list |
| Part cards | click or tap a part in 3D (faint casings do not swallow clicks), or pick from the list; Esc closes |
| Controls | mouse orbit, wheel zoom, reset view; one-finger touch orbit; tap to select (all driven in the check) |
| Share | `#/s/<scene>/<step>` per scene and step, "Copy link" copies it, browser Back works, step past the end clamps, unknown scene shows a not-found page |
| Landing page | own design (light, indigo accent), live auto-rotating hero cycling through a scene's steps, gallery with six thumbnails rendered from the real scenes at load, how it works, Ask section, who it is for, footer. Works at 390 px wide without horizontal scroll |
| "Ask anything" | dialog: topic, API key (password field), model (Sonnet 5.5 default, Opus 5.5, Haiku 5.5). Browser calls `api.anthropic.com` directly, validator gate, one repair round with the exact issues, then gives up and renders nothing. Download JSON for the result. A generated scene lives in memory only |
| Validator | TypeScript port of `tools/validate.py`; same 24 broken fixtures; on all 24 it returns exactly the same error codes and paths as the Python validator (compared once, not kept as a test) |
| Fact check | six scenes edited, table in `FACTCHECK.md` |

## What was verified, and how

- `npm test`: 34 passed (24 fixtures rejected with the code in the file name, 6 scenes valid, repair-once and give-up-after-repair of the live flow).
- `npm run verify` (`scripts/verify.mjs`, real Chrome, built `dist/` served locally): **66 passed, 0 failed**. Report: `evidence/verify-report.json`; screenshots: `evidence/` (every step of all six scenes, landing desktop and phone, part card, Ask dialog and its failure state, phone explorer).
- What I saw in the screenshots: models read as proper 3D with soft shadows and thin edges; highlighted parts stay solid and the rest fade to a ghost; flow dots run along their paths with halos; the lock's pin stacks rise and line up on the red shear plane; the neural network hero shows blue input spheres lighting up on step 1. Weak spots I saw: primitive shapes look schematic (as the review said), some dimmed ghost parts leave odd grey shadows, and on a portrait phone the model sits in the middle of a tall stage with empty space above.
- Ask with a **mocked** API answer: first answer invalid (`id: "Bad Id"`), second valid; the second request carried the validator's issue text; the key was sent as `x-api-key`; the key was not found in localStorage, sessionStorage, cookies, URL, page text or HTML.
- Ask against the **real** `api.anthropic.com` with a bogus key: the browser request is not blocked by CORS and the page shows "The API key was rejected." (HTTP 401). So the browser-to-API path with our headers works.
- Built `dist/` loads its assets from a sub-path (`/sub/path/`, HTTP 200 on JS and CSS).

## Not verified

- A real generation with a real key (costs money, needs the user's key): the prompt and repair loop are ported from the Kotlin app and covered by the mock, but real model answers in the browser have not been seen. Expect some topics to fail twice.
- Safari, Firefox, real phones, real GPUs: only headless Chrome on a Mac (Metal). Touch was simulated with Chrome DevTools touch events.
- Fact-check sources were web-search summaries, primary pages not opened; nobody outside this project has read the texts.
- Accessibility beyond labels and keyboard steps; no screen-reader pass.
- Bundle is 633 KB (161 KB gzip) in one chunk; load time on a slow phone not measured.
- The deploy workflow has not run (no remote yet), so the Pages build on GitHub is untested; the same commands (`npm ci`, `npm test`, `npm run build`) pass locally.
- No analytics, so "does anyone open it" cannot be answered yet (see LAUNCH.md, hosting and measuring).

## Needs from the orchestrator

Decision taken 2026-12-06: GitHub Pages, name Cutaway. The workflow `.github/workflows/pages.yml`, `og.png`, the Issues support link and the README are in the repo. Two commands remain (not run; the `gh api` call is untested because the repo does not exist yet; the user is signed in to `gh` as Fuze5k). Run them in this folder, in this order, so the first workflow run finds Pages enabled:

1. Create the public repo (no push yet):
```bash
cd ~/Projects/earn/products/lab-web && gh repo create Fuze5k/lab-web --public --source . --remote origin --description "Interactive 3D explainers you open with a link: step through a heat pump, an engine or a lock. Static site, no tracking, optional bring-your-own-key generation."
```
2. Enable Pages with source "GitHub Actions", then push (the push starts the first deploy):
```bash
gh api -X POST repos/Fuze5k/lab-web/pages -f build_type=workflow && git push -u origin main
```
If the `gh api` call fails, the same switch is in the repo on github.com: Settings → Pages → Build and deployment → Source: GitHub Actions; then re-run the workflow (`gh workflow run pages.yml`).
After the deploy, check `https://fuze5k.github.io/lab-web/` (landing, one scene URL, the og image URL) and tick the result here.

## Next steps

1. Orchestrator: run the two commands above, check the live URL, then settle the final name.
2. After the first month: read the numbers, write keep / change / stop here and in `TRACKER.md`.
3. Product work, in order of value: a real generation test with the user's key (via `secret run`), more scenes (a few per week from the Ask flow, each reviewed), scene share-by-URL for generated scenes (compress JSON into the hash), a lighter hero for slow phones.

## 2026-12-06 live (orchestrator)
- Repo https://github.com/Fuze5k/lab-web (public, MIT), Pages workflow ran green, site https://fuze5k.github.io/lab-web/ returns 200, og.png 200, title "Cutaway: see how things work, step by step". Scene URL `#/s/heat-pump/2` renders (seen in the browser pane, narrow layout: step dots, copy link, Ask anything). User ran the repo command after the static malware/backdoor review (clean: no eval/exec, one outbound host api.anthropic.com, npm packages only from registry.npmjs.org, 0 audit findings; the code of the 94 packages not read).
- Measuring (2026-12-06, user's yes): Cloudflare Web Analytics (cookieless, no individual tracking), account of the personal Gmail, site fuze5k.github.io; numbers: dash.cloudflare.com > Observability > Web analytics. Site copy changed from "no analytics" to a visit-counter line. First check 2027-01-06.
