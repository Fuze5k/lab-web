# lab-web: status (2026-12-25)

## The whole thing first (2026-12-25)

The first person outside the making of it (the owner, on their phone) said that the stages stop and start and the machine is seen
whole only at the end. Now every explainer opens with everything at work, without a stop; "Step by step" then takes it apart.

- The view before step 1 is `WHOLE` (`src/core/steps.ts`), its words are in `src/catalog.ts`. The scene files and their format did not change; a generated scene shows its summary there.
- The engine runs all four strokes at 0.8 s each; the key goes in, turns, turns back and comes out; all paths of the other scenes flow at once; in the neural network forward and backward take turns and the error sinks for five rounds, then it starts over.
- Links: `#/s/<scene>` is the new view; links to a step mean the same step as before.
- The front page shows the running engine instead of turning through its steps.

## v2 (live since 2026-12-25)

v2 was merged into `main` and deployed on 2026-12-25. It answers a strict review; the list of what was wrong is in `evidence/v2/defects-before.txt`.

| Finding | What v2 does |
|---|---|
| Models cut off or too tight | the camera distance comes from the measured outline of each model through all its steps (`src/viewer/framing.ts`), minus what the buttons cover; it steps back while a visitor turns the model if it would be cut off |
| Engine wrong or unclear | one crank angle places crank, rod, piston, both camshafts, valves, springs, spark and gas (`src/models/engine-math.ts`); cut-open model; each step plays its stroke slowly; a bar turns the crank by hand |
| "Checked by hand against standard references" | gone everywhere; the page has a block "How the six were checked, exactly"; sources with quotes in `FACTCHECK.md` |
| Found on the way: lock | two of five driver pins did not cross the shear line, and the key ran through the pins; now the pins ride on the key's edge and the plug turns only when all five splits line up |
| Found on the way: rest | faded parts are pale solids instead of 14 % ghosts; heat pump, dam and greenhouse have drawn shapes; arrowheads show direction; "works on phones" was not measured and is gone; on a phone the model, the step text and Back/Next share the first screen |

### Repairs after two reviewers (2026-12-25)

All 26 findings were checked first; every one was real. Before and after in one picture: `evidence/v2/before-after.png` (main against v2, not in git).

| Finding | Now |
|---|---|
| Turned round, lock, engine, heat pump and dam showed a closed grey back | the body turns to glass when it is seen from behind |
| Dragging the bar contradicted the text | the text and the step follow the bar |
| Engine steps raced through the other strokes | a step repeats its own stroke, the picture fades over; the whole cycle runs only in step 5 |
| Phone: the part card covered the part, chips were cut off, Back/Next moved, no hint | the card takes the place of the step's text; chips wrap; the model's height follows from the longest text; "Drag to turn · tap a part" |
| Heat pump: arrows buried in the pipes, grey pipe, a house like a wardrobe, compressor in the air | arrows ride in front of the pipes with a white edge, the pipe with the arrows is always lit, a house with a room, an open outdoor unit |
| Neural network: grey balls as heavy as the active ones, a pole nobody explained | pale layers without shadows; an error scale with "high" and "low" that appears in step 3 |
| Greenhouse: "more gas" showed no more gas; two molecules overlapped; a dashed line in the ground | five more molecules and two more arrows down in step 5; molecules named CO2, H2O, CH4 |
| The cam cut into the valve | domed valve tip, cam outline worked out from it; tested over the whole turn |
| Dead "Done" button; play did nothing in lock step 1; step numbers beside the bar | the last button opens the next explainer; play goes on to the next step; numbers moved to the panel |
| Texts: valve spring, crank weight, "the cylinders overlap", plug not explained, 90 % without a source, cost of a generation | corrected; sources in `FACTCHECK.md`; the 90 % line is gone from the front page |
| Slow first picture | shapes and studio light are worked out when the site is built; still later than on `main`, see below |
| Heavy frames, nothing reacts to a slow device | solid parts are drawn front to back, and the page lowers sharpness and shadows by itself when frames take longer than 25 ms (`src/viewer/pace.ts`) |

Checked: `npm test` 120 passed; `npm run verify` 122 passed, 0 failed (headless Chrome). What that covers: every step of every scene
at 11 window sizes from 320x568 to 2560x1080 is whole; every scene turned all the way round at 1360x860 and 390x844, from step 1; every
step's text, chips and buttons uncovered on the first screen at 430x932, 390x844 and 360x740. On shorter screens (360x640, 320x568, a phone on
its side) the longest texts have to be scrolled.

Speed, `scripts/speed.mjs`, medians, this Mac under very heavy load from other work (load 350-400 on 16 cores): compare the columns, do not quote the digits.

| | main | v2 before the repairs | v2 now |
|---|---|---|---|
| engine, laptop: text / first picture | 381 / 407 ms | 184 / 738 ms | 370 / 634 ms |
| engine, processor slowed 4 times | 663 / 788 ms | 634 / 1905 ms | 636 / 1451 ms |
| engine, slowed 4 times, slow network | 1499 / 1572 ms | 705 / 2794 ms | 850 / 2305 ms |
| heat pump, slowed 4 times | 374 / 451 ms | 314 / 1136 ms | 286 / 760 ms |
| front page, slowed 4 times | 904 / 715 ms | 335 / 1216 ms | 257 / 744 ms |
| engine: graphics chip per frame, phone-size window | 0.38 ms | 0.46 ms | 0.51 ms; lowest quality 0.19 ms |
| heat pump: the same | 0.37 ms | 0.49 ms | 0.43 ms; lowest quality 0.20 ms |
| engine: processor per frame | 0.5 ms | 0.8 ms | 0.8 ms |
| all files except the shapes (gzip) | 163 KB | 197 KB | 213 KB, plus 13 to 49 KB of shapes per scene |

So the front page is level with `main`, but **the first picture of the engine and the heat pump still comes about 1.5 to 1.8 times later than on `main`** (it was about 1.8 to 2.5 times).
The frame rate is 60 on all three, but only on this Mac's strong graphics chip (M3 Max): that says nothing about a weak one. A test
with the graphics drawn by the processor gave no usable numbers on the overloaded Mac; it only showed that the page does lower its quality by itself.

Not verified: a real phone and any weak graphics chip; Safari and Firefox; a real generation with a key (the cost line is an estimate); nobody
outside has read the texts or used v2; the sources were read by an automated reader that returned quotes.

Published on 2026-12-25; a push to `main` deploys by itself. The new page says openly that an AI wrote and checked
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
| Landing page | own design (light, indigo accent), live hero with the engine running, gallery with six thumbnails rendered from the real scenes at load, how it works, Ask section, who it is for, footer. Works at 390 px wide without horizontal scroll |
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
