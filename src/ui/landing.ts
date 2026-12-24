import { BRAND, ISSUES_URL } from "../brand";
import { byId, catalog } from "../catalog";
import { clear, h } from "../dom";
import { SceneViewer } from "../viewer/viewer";

const HERO_ID = "neural-network";

export interface Landing {
  dispose: () => void;
  scrollTo: (section: string) => void;
}

const thumbCache = new Map<string, string>();

async function makeThumbnails(onReady: (id: string, url: string) => void, isAlive: () => boolean) {
  const off = h("div", { class: "thumb-offscreen" });
  document.body.append(off);
  // One viewer draws all six pictures: a WebGL context per picture would be six times the start-up work.
  let v: SceneViewer | null = null;
  for (const entry of catalog) {
    if (!isAlive()) break;
    let url = thumbCache.get(entry.scene.id);
    if (!url) {
      v ??= new SceneViewer(off, { interactive: false, pixelRatio: 1.5, margin: 26 });
      v.load(entry.scene);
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
  const heroViewer = new SceneViewer(heroHost, { interactive: true, autoRotate: true });
  // The caption pill sits at the bottom of the stage.
  heroViewer.setInsets({ top: 0, right: 0, bottom: 56, left: 0 });
  heroViewer.load(hero);
  let heroStep = 0;
  const showHeroStep = () => {
    heroViewer.setStep(heroStep);
    caption.replaceChildren(
      h("span", { class: "cap-num" }, `${heroStep + 1}/${hero.steps.length}`),
      h("span", { class: "cap-title" }, hero.steps[heroStep].title.replace(/^\d+\.\s*/, "")),
    );
  };
  showHeroStep();
  const timer = window.setInterval(() => {
    heroStep = (heroStep + 1) % hero.steps.length;
    showHeroStep();
  }, 4200);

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
        h("a", { class: "btn primary big", href: "#/s/neural-network/1" }, "See how a network learns"),
        h("a", { class: "btn ghost big", href: "#/gallery" }, "Browse six explainers"),
      ),
      h("p", { class: "fine" }, "Free and open source. Works on phones, tablets and laptops."),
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
      card("1", "Pick a topic", "Six hand-checked explainers are ready: engines, energy, locks, climate and machine learning. Each has four to five steps."),
      card("2", "Step through it", "Every step highlights the parts that matter, dims the rest, and animates what flows or moves. Use the arrow keys or the buttons."),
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
  const gallery = h("section", { class: "block", id: "gallery" }, h("h2", {}, "Six explainers, ready now"), h("p", { class: "sub" }, "Explanations checked by hand against standard references. Each one opens in your browser."), gridEl);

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
        h("ul", { class: "ticks" }, h("li", {}, "Your key stays in this tab’s memory and goes only to api.anthropic.com."), h("li", {}, "No account, no server of ours in between."), h("li", {}, "You pay Anthropic directly, a few cents per scene.")),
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
    h("div", { class: "muted" }, "No ads, no cookies. Visits are counted with Cloudflare Web Analytics, which sets no cookies and tracks no individual visitors. Explanations are written for general readers; check anything you rely on for work or study against a textbook."),
    h("div", {}, "Found a mistake or something broken? ", h("a", { href: ISSUES_URL, target: "_blank", rel: "noopener" }, "Tell us on GitHub"), "."),
  );

  host.append(nav, h("main", {}, heroSection, how, gallery, askSection, who), footer);

  void makeThumbnails(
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
      clearInterval(timer);
      heroViewer.dispose();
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
