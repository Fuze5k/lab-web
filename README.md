# lab-web (working name: Cutaway)

Interactive 3D explainers in the browser. A static site: no backend, no ads, no cookies, only an anonymous visit counter (Cloudflare Web Analytics).
Open a link, orbit the model, step through it, tap a part for its card. An optional "Ask anything" box lets a
visitor paste their own Anthropic API key and generate a new explainer; the key stays in memory and the browser
calls the API directly.

Live (after the first deploy): https://fuze5k.github.io/lab-web/ · Problems and mistakes in an explanation: [GitHub Issues](https://github.com/Fuze5k/lab-web/issues).

Web port of [Concept Lab](https://github.com/Fuze5k/concept-lab) (a PICO/Android XR app). Same scene format
(`spec/FORMAT.md`, `conceptlab/1`), same six scenes, same validator rules and the same 24 broken-scene fixtures.
MIT, see `LICENSE` (the Concept Lab authors' notice is kept).

## Run

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # validator against 24 broken fixtures + 6 scenes + the repair loop
npm run build        # type-check and build to dist/ (relative paths: works under any sub-path)
npm run verify       # drives dist/ in headless Chrome, writes evidence/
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
| `src/viewer/viewer.ts` | three.js viewer: parts, flows, moves, dimming, picking, orbit |
| `src/ui/` | landing page, explorer (step panel, part cards), Ask dialog |
| `src/scenes/*.json` | the six bundled scenes (fact-checked, see `FACTCHECK.md`) |
| `tests/` | validator fixtures and the live-flow test |
| `scripts/verify.mjs` | end-to-end check in a real browser |
| `scripts/make-og.mjs` | renders `public/og.png` |
| `evidence/` | screenshots and `verify-report.json` from the last run |

## Routes

`#/` landing · `#/s/<scene>/<step>` a scene at a step (1-based) · `#/custom/<step>` a scene generated in this tab (memory only).
