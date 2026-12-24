import { BRAND, FACTCHECK_URL, ISSUES_URL } from "../brand";
import { byId, catalog } from "../catalog";
import { clear, h } from "../dom";
import { load3d, type SceneViewer } from "../viewer/lazy";

export const HERO_ID = "four-stroke-engine";

export interface Landing {
  dispose: () => void;
  scrollTo: (section: string) => void;
}

const thumbCache = new Map<string, string>();

async function makeThumbnails(onReady: (id: string, url: string) => void, isAlive: () => boolean) {
  const { SceneViewer: Viewer, lookOf } = await load3d();
  const off = h("div", { class: "thumb-offscreen" });
  document.body.append(off);
  // One viewer draws all six pictures: a WebGL context per picture would be six times the start-up work.
  let v: SceneViewer | null = null;
  for (const entry of catalog) {
    if (!isAlive()) break;
    let url = thumbCache.get(entry.scene.id);
    if (!url) {
      const look = await lookOf(entry.scene.id);
      if (!isAlive()) break;
      v ??= new Viewer(off, { interactive: false, pixelRatio: 1.5, margin: 26 });
      v.load(entry.scene, look);
      url = v.snapshot(entry.thumbStep);
      thumbCache.set(entry.scene.id, url);
    }
    onReady(entry.scene.id, url);
    await new Promise((r) => setTimeout(r, 30));
  }
  v?.dispose();
  off.remove();
}

export function mountLanding(host: HTMLElement, handlers: { openAsk: () => void }): Landing {
  clear(host);
  let alive = true;

  const hero = byId(HERO_ID)!.scene;
  const heroHost = h("div", { class: "hero-viewer" });
  const caption = h("div", { class: "hero-caption" });
  const heroStage = h("div", { class: "hero-stage" }, heroHost, caption);
  let heroViewer: SceneViewer | null = null;
  let heroStep = 0;
  const showHeroStep = () => {
    heroViewer?.setStep(heroStep);
    caption.replaceChildren(
      h("span", { class: "cap-num" }, `${heroStep + 1}/${hero.steps.length}`),
      h("span", { class: "cap-title" }, hero.steps[heroStep].title.replace(/^\d+\.\s*/, "")),
    );
  };
  showHeroStep();
  let timer = 0;
  load3d()
    .then(async ({ SceneViewer: Viewer, lookOf }) => {
      if (!alive) return;
      const v = new Viewer(heroHost, { interactive: true, sway: true });
      heroViewer = v;
      // The caption pill sits at the bottom of the stage.
      v.setInsets({ top: 0, right: 0, bottom: 56, left: 0 });
      const look = await lookOf(HERO_ID);
      if (!alive) return;
      v.load(hero, look);
      const next = () => {
        heroStep = (heroStep + 1) % hero.steps.length;
        showHeroStep();
        return true;
      };
      // The page turns when a stroke has been shown, not by the clock; without motion there is only the clock.
      if (v.timeline?.playing()) v.timeline.onEnd = next;
      else timer = window.setInterval(next, 4500);
    })
    .catch(() => {});

  const nav = h(
    "header",
    { class: "site-nav" },
    h("a", { class: "brand", href: "#/" }, h("span", { class: "brand-mark", "aria-hidden": "true" }), BRAND),
    h(
      "nav",
      {},
      h("a", { href: "#/how" }, "How it works"),
      h("a", { href: "#/gallery" }, "Explainers"),
      h("a", { href: "#/who" }, "Who it’s for"),
      h("button", { class: "btn primary small", type: "button", onclick: () => handlers.openAsk() }, "Ask anything"),
    ),
  );

  const heroSection = h(
    "section",
    { class: "hero" },
    h(
      "div",
      { class: "hero-copy" },
      h("span", { class: "eyebrow" }, "Interactive 3D explainers"),
      h("h1", {}, "See how things ", h("em", {}, "actually"), " work."),
      h("p", { class: "lede" }, "Open a link, turn the model with your finger or mouse, and step through a heat pump, an engine or a lock one idea at a time. No sign-up, no install, no ads."),
      h(
        "div",
        { class: "cta-row" },
        h("a", { class: "btn primary big", href: "#/s/four-stroke-engine/1" }, "Open the engine"),
        h("a", { class: "btn ghost big", href: "#/gallery" }, "Browse six explainers"),
      ),
      h("p", { class: "fine" }, "Free and open source. Made for phones, tablets and laptops; tested in Chrome."),
    ),
    heroStage,
  );

  const how = h(
    "section",
    { class: "block", id: "how" },
    h("h2", {}, "A model you can poke, a story you can follow"),
    h(
      "div",
      { class: "grid3" },
      card("1", "Pick a topic", "Six explainers are ready: engines, energy, locks, climate and machine learning. Each has four or five steps."),
      card("2", "Step through it", "Every step colours the parts that matter, pales the rest, and shows what flows or moves. The engine and the lock have a bar: drag it and turn them by hand."),
      card("3", "Turn it, tap it", "Orbit with a finger or mouse. Tap any part for a card that says what it is and why it is there. Every step has its own link to share."),
    ),
  );

  const gridEl = h("div", { class: "gallery-grid" });
  const thumbs = new Map<string, HTMLElement>();
  for (const c of catalog) {
    const img = h("div", { class: "thumb loading" });
    thumbs.set(c.scene.id, img);
    gridEl.append(
      h(
        "a",
        { class: "gcard", href: `#/s/${c.scene.id}/1` },
        img,
        h("div", { class: "gcard-body" }, h("span", { class: "tag" }, c.tag), h("h3", {}, c.scene.title), h("p", {}, c.scene.summary), h("span", { class: "gcard-meta" }, `${c.scene.steps.length} steps · ${c.scene.parts.length} parts`)),
      ),
    );
  }
  const gallery = h("section", { class: "block", id: "gallery" }, h("h2", {}, "Six explainers, ready now"), h("p", { class: "sub" }, "Written and checked by an AI, not by an engineer or a teacher. ", h("a", { href: "#/checked" }, "How they were checked, exactly"), "."), gridEl);

  const checked = h(
    "section",
    { class: "block checked", id: "checked" },
    h("h2", {}, "How the six were checked, exactly"),
    h(
      "div",
      { class: "grid3" },
      card("Who", "An AI, no outside expert", "Claude, an AI model, wrote the texts, drew the models and checked both. No engineer, scientist or teacher has reviewed them yet."),
      card("Numbers", "Compared with named pages", "On 24 December 2026 the figures in the texts were compared with pages from NASA, the IEA, Energy Systems Catapult, Ember and Wikipedia. What was not looked up is listed in the fact check below."),
      card("Models", "Simplified, not to scale", "In the engine and the lock one number places every moving part, and automatic tests check that rod, crank, valves, key and pins stay connected. It is a drawing that moves, not a physics simulation."),
    ),
    h("p", { class: "sub" }, h("a", { href: FACTCHECK_URL, target: "_blank", rel: "noopener" }, "The full list of claims and sources"), " · ", h("a", { href: ISSUES_URL, target: "_blank", rel: "noopener" }, "Tell us about a mistake")),
  );

  const askSection = h(
    "section",
    { class: "block ask-block", id: "ask" },
    h(
      "div",
      { class: "ask-split" },
      h(
        "div",
        {},
        h("span", { class: "eyebrow" }, "Optional"),
        h("h2", {}, "Ask for something we did not build"),
        h("p", { class: "sub" }, "Paste your own Anthropic API key, type a topic, and Claude assembles a new explainer in the same open format. A strict checker rejects anything malformed, and sends the exact problems back once so the model can fix them."),
        h("ul", { class: "ticks" }, h("li", {}, "Your key stays in this tab’s memory and goes only to api.anthropic.com."), h("li", {}, "No account, no server of ours in between."), h("li", {}, "You pay Anthropic directly for what the model uses."), h("li", {}, "The checker looks at the format, not at the facts: read a generated explainer with care.")),
        h("button", { class: "btn primary big", type: "button", onclick: () => handlers.openAsk() }, "Ask anything"),
      ),
      h(
        "pre",
        { class: "code-card", "aria-label": "Example of the scene format" },
        `{\n  "schema": "conceptlab/1",\n  "id": "heat-pump",\n  "parts": [ { "id": "compressor",\n      "shape": "cylinder", "pos": [0, 0.85, 0],\n      "color": "#f97316", ... } ],\n  "flows": [ { "id": "hot_side", ... } ],\n  "steps": [ { "title": "The compressor adds pressure",\n      "highlight": ["compressor"],\n      "flows": ["hot_side"] } ]\n}`,
      ),
    ),
  );

  const who = h(
    "section",
    { class: "block", id: "who" },
    h("h2", {}, "Made for people who want the idea, not the textbook page"),
    h(
      "div",
      { class: "grid3" },
      card("Teachers", "Put a link on the board", "Open a step in front of the class, point at a part, move on. Share a link to the exact step you want students to look at."),
      card("Students", "Learn at your own pace", "Go back a step, tap a part you did not get, turn the model around. Short texts, plain words."),
      card("Curious people", "Finally see inside", "How does a lock know the right key? Why is a heat pump more efficient than a heater? Find out in two minutes."),
    ),
  );

  const footer = h(
    "footer",
    { class: "site-footer" },
    h("div", {}, h("strong", {}, BRAND), " · open source under the MIT licence · built with three.js"),
    h("div", { class: "muted" }, "No ads, no cookies. Visits are counted with Cloudflare Web Analytics, which sets no cookies and tracks no individual visitors. Explanations are simplified for general readers; check anything you rely on for work or study against a textbook."),
    h("div", {}, "Found a mistake or something broken? ", h("a", { href: ISSUES_URL, target: "_blank", rel: "noopener" }, "Tell us on GitHub"), "."),
  );

  host.append(nav, h("main", {}, heroSection, how, gallery, checked, askSection, who), footer);

  // Pictures for the gallery are drawn when it comes near the screen, not while the page is opening.
  const nearGallery = new IntersectionObserver(
    (seen) => {
      if (!seen.some((e) => e.isIntersecting)) return;
      nearGallery.disconnect();
      void drawThumbnails();
    },
    { rootMargin: "500px" },
  );
  nearGallery.observe(gridEl);
  const drawThumbnails = () => makeThumbnails(
    (id, url) => {
      const t = thumbs.get(id);
      if (!t) return;
      t.style.backgroundImage = `url(${url})`;
      t.classList.remove("loading");
      t.setAttribute("data-ready", "1");
    },
    () => alive,
  );

  return {
    dispose() {
      alive = false;
      nearGallery.disconnect();
      clearInterval(timer);
      heroViewer?.dispose();
      clear(host);
    },
    scrollTo(section) {
      const el = section ? host.querySelector(`#${section}`) : null;
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      else window.scrollTo({ top: 0 });
    },
  };
}

function card(kicker: string, title: string, body: string) {
  return h("div", { class: "card" }, h("span", { class: "kicker" }, kicker), h("h3", {}, title), h("p", {}, body));
}
