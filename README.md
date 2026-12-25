# lab-web (working name: Cutaway)

Interactive 3D explainers in the browser. A static site: no backend, no ads, no cookies, only an anonymous visit counter (Cloudflare Web Analytics).
Open a link, see the whole thing run, orbit the model, step through it, tap a part for its card. An optional "Ask anything" box lets a
visitor paste their own Anthropic API key and generate a new explainer; the key stays in memory and the browser
calls the API directly.

Live (after the first deploy): https://fuze5k.github.io/lab-web/ · Problems and mistakes in an explanation: [GitHub Issues](https://github.com/Fuze5k/lab-web/issues).

Web port of [Concept Lab](https://github.com/Fuze5k/concept-lab) (a PICO/Android XR app). Same scene format
(`spec/FORMAT.md`, `conceptlab/1`), same six topics, same validator rules and the same 24 broken-scene fixtures. Five of the six scenes
have been redrawn here, four of them as cut-open models (engine, lock, dam, heat pump); the engine and the lock are linked machines you can turn by hand.
MIT, see `LICENSE` (the Concept Lab authors' notice is kept).

## Run

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # validator, repair loop, framing, engine and lock kinematics, drawn models, shape files
npm run build        # type-check and build to dist/ (relative paths: works under any sub-path)
npm run verify       # about ten minutes; one part: npm run verify -- --part phone
                     # drives dist/ in headless Chrome, writes evidence/verify-report.json and pictures to evidence/v2/verify/ (not in git)
```

`npm run verify` needs Google Chrome installed (it uses `playwright-core` with `channel: "chrome"`).

## Deploy

`.github/workflows/pages.yml` runs the tests, builds and publishes `dist/` to GitHub Pages on every push to `main`
(Settings → Pages → Source: GitHub Actions). The build uses relative paths, so it also works under any other path or
host. `public/og.png` is the social preview image; regenerate it after a design change with `npm run build && node scripts/make-og.mjs`.
The `og:url` and `og:image` addresses in `index.html` assume `fuze5k.github.io/lab-web`; change them if the address changes.

## Layout

| Path | What |
|---|---|
| `src/core/` | scene types, validator (port of `tools/validate.py`), JSON extraction, step maths, Anthropic client with one repair round |
| `src/viewer/viewer.ts` | three.js viewer: parts, flows, moves, fading, picking, orbit |
| `src/viewer/framing.ts` | where the camera stands so the whole model fits any window, from its measured outline |
| `src/viewer/pace.ts` | lowers the picture's quality on a device that cannot keep up (`?quality=full`, `medium` or `low` in the address holds one level) |
| `src/viewer/room-light.ts` | the studio light as a formula; blurred for dull surfaces when the site is built |
| `src/models/` | how the bundled scenes are drawn: `*-shapes.ts` build the shapes; `engine-math.ts` and `lock-math.ts` turn one number into every part's place |
| `src/models/pack.ts`, `src/viewer/unpack.ts` | the shapes as small files, written when the site is built (`vite.config.ts`) and read in the browser; without them the browser builds the shapes itself |
| `src/ui/timeline.ts` | the bar that turns the engine and the lock by hand |
| `src/ui/` | landing page, explorer (step panel, part cards), Ask dialog |
| `src/scenes/*.json` | the six bundled scenes: texts, parts, steps (written and checked by an AI, no outside expert; exactly how: `FACTCHECK.md`) |
| `tests/` | validator fixtures, live flow, framing, engine, lock, models, shape files, light, quality |
| `scripts/verify.mjs` | end-to-end check in a real browser |
| `scripts/make-og.mjs` | renders `public/og.png` |
| `scripts/stills.mjs` | stills of any scene and step at any window size, also turned |
| `scripts/speed.mjs` | time to the text and to the first picture, frames per second, for several builds side by side |
| `evidence/` | `verify-report.json` from the last run; the PNG files are from the first version (2026-12-06) |

## Routes

`#/` landing · `#/s/<scene>` a scene with everything at work · `#/s/<scene>/<step>` the same scene at a step (1-based) · `#/custom` and `#/custom/<step>` a scene generated in this tab (memory only).
