# lab-web: launch notes (draft, 2026-12-06)

Everything here is a draft for the orchestrator and the user. Nothing was bought, registered, deployed or posted.
Text meant to go out in the user's name goes through the humanizer and is shown first.

## 1. Name

The site works under any name (`src/brand.ts`, the title in `index.html`). A quick, shallow check on 2026-12-06: a DNS lookup of each domain
(a record means taken or parked; **no record does not mean free**: it can be registered without records) and two web searches. No trademark search was done: **unverified**.

| Name | Fit | Domains seen | Note |
|---|---|---|---|
| **Cutaway** (working name) | exact term for "see inside", one word | cutaway.app, .dev, .io, .com, .xyz all have DNS records | no consumer product with this name found by search; a GitHub project "cutaway" exists. Domains probably taken, so we would need a variant (trycutaway.com, getcutaway.com also resolve) |
| **Innards** | playful, memorable | innards.dev has no DNS record; innards.app resolves | may sound gross for schools; nothing found by search |
| **Seethrough** | clear | seethrough.com and .io have no DNS record | very common word, trademarks in other fields likely |
| **Crosssection** | accurate, technical | crosssection.app and .io have no DNS record | two words run together; reads like engineering |
| **Workings** | friendly, "inner workings" | workings.app, workings.dev resolve | nothing found by search |
| Unfold, Explainer Lab, Mechanic (from the review) | | not checked here | "Unfold" is crowded |

Recommendation: keep Cutaway while testing interest (the name does not change what is measured); before spending on a domain, check the shortlist at a registrar and run a trademark search for the top two. If a clean `.com` or `.app` matters, Seethrough or Crosssection are the ones with open DNS.

Existing products in the space (from search, 2026-12-06): Explain 3D (iOS/Android/Mac apps, paid and free versions), Tech Explained (Google Play, 3D cutaways of everyday things), How Things Work (App Store), Animagraffs (explainer videos), Mechanical Pencil (web), XO3D Studio (custom interactive modules). We do not beat them on model quality: ours are primitive shapes. What we have: opens from a link with no install, every step has its own URL, the format is open, and the visitor can generate a new topic with their own key.

## 2. Who it is for

| Who | What they do with it |
|---|---|
| Teachers (physics, tech, science, computing) | open a step on the class screen, point at a part, send the link of the exact step as homework |
| Students | step back and forth, tap parts they did not understand, turn the model |
| Curious people | find out how a lock knows its key in two minutes, no sign-up |

## 3. Landing copy (already on the site)

- Headline: **See how things actually work.**
- Sub: Open a link, turn the model with your finger or mouse, and step through a heat pump, an engine or a lock one idea at a time. No sign-up, no install, no ads.
- Buttons: Open the engine / Browse six explainers (v2; v1 opened the network)
- Three steps: Pick a topic / Step through it / Turn it, tap it
- Checked block (v2): who checked the texts and models (an AI, no outside expert), what the numbers were compared with, what the models are not
- Ask block: Ask for something we did not build. Paste your own Anthropic API key, type a topic, and Claude assembles a new explainer in the same open format. A strict checker rejects anything malformed and sends the exact problems back once so the model can fix them.
- Footer: open source under MIT, built with three.js; no ads, no cookies, visits counted with cookieless Cloudflare Web Analytics; "check anything you rely on for work or study against a textbook".

Analytics were added 2026-12-06 (Cloudflare Web Analytics, cookieless); the footer line changed in the same release.

## 4. How it could earn later (honest, no promises)

Today it earns nothing and costs nothing to run (static files, visitors pay their own API usage). The first month tests whether anyone opens it and comes back.

| Idea | What it would need | Weak point |
|---|---|---|
| School or course licence | a pack of 20-50 checked scenes for one subject, a teacher page, offline/self-hosted download, an invoice | selling to schools is a sales job; the earn goal excludes marketing-dependent income, this track allows it. Needs real teacher feedback first |
| Pro tier | generation without the visitor's own key (we hold the key and sell credits), saved and shareable generated scenes | needs a backend, abuse control, and a payment channel that pays out in Ukraine: Gumroad is PayPal-only and Lemon Squeezy is closing on 2027-03-31 (from the review), PayPal receiving in Ukraine is unverified |
| Sponsored or course embeds | iframe-able scenes for course authors | needs an audience first |

None of these starts before there is a visible interest signal. Measuring without tracking: GitHub Pages gives no visitor numbers; Cloudflare Pages offers cookieless Web Analytics (counts visits, no personal data). Using it means changing the "no analytics" line. Decision for the user, once, at hosting time.

## 5. Hosting (not done)

| | GitHub Pages | Cloudflare Pages |
|---|---|---|
| Cost | free for public repos | free tier |
| Needs from the user | a yes to create the public repo `Fuze5k/lab-web` (the `gh` login already exists); no new sign-in | a Cloudflare account (sign-up and sign-in are the user's own steps), then connect the repo or upload `dist/` |
| URL | `https://fuze5k.github.io/lab-web/` (built with relative paths: works under a sub-path, checked) | `https://<project>.pages.dev` |
| Custom domain | a CNAME at the registrar plus a setting in the repo | easiest if the domain's DNS is also on Cloudflare |
| Visitor counts | none | cookieless Web Analytics available |
| Deploy | a GitHub Actions workflow builds `dist/` and publishes | git integration builds on push |

Recommendation: GitHub Pages first (no new account, reversible, nothing to pay); move to Cloudflare Pages only if numbers are wanted or a domain is bought.

Done before going live (2026-12-06): `og:image` (`public/og.png`, 1200x630), the Pages workflow, support link (GitHub Issues), README. `noindex` is not set, so search engines may list the site. Still open: the final name (the orchestrator decided to go live as Cutaway and check later; the name is one constant plus the `<title>`, the og tags and the README).

Repo description (for `gh repo create`): "Interactive 3D explainers you open with a link: step through a heat pump, an engine or a lock. Static site, no tracking, optional bring-your-own-key generation." 

## 6. Support text (draft)

> Something not working? It is a static site, so most problems are the browser: it needs WebGL (Chrome, Edge, Firefox and Safari all have it). Open an issue at https://github.com/Fuze5k/lab-web/issues with the browser, the device and what you saw.
> The scenes are explanations for general readers. If you find a mistake, open an issue with the scene and step and it will be fixed.

The same link is in the site footer. No personal email is published.

## 7. Privacy text (draft)

> This site has no accounts, no cookies and no ads. If you use "Ask anything", your API key stays in the memory of this tab and is sent only to api.anthropic.com, from your browser; closing the tab forgets it. Your topic is sent to Anthropic under your own account and their terms.
