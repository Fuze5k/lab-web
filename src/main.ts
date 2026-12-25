import "./style.css";
import { BRAND } from "./brand";
import { byId, catalog } from "./catalog";
import type { Scene } from "./core/scene";
import { WHOLE } from "./core/steps";
import { h } from "./dom";
import { openAsk } from "./ui/ask";
import { askForShapes, load3d } from "./viewer/lazy";
import { type Explorer, mountExplorer } from "./ui/explorer";
import { HERO_ID, type Landing, mountLanding } from "./ui/landing";

type Route =
  | { kind: "home"; section?: string }
  | { kind: "scene"; id: string; step: number }
  | { kind: "custom"; step: number };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  // Steps are counted from 1 in links; a link without a number opens the whole thing at work.
  const toStep = (s: string | undefined) => {
    const n = Number.parseInt(s ?? "", 10);
    return Number.isFinite(n) && n >= 1 ? n - 1 : WHOLE;
  };
  if (parts[0] === "s" && parts[1]) return { kind: "scene", id: parts[1], step: toStep(parts[2]) };
  if (parts[0] === "custom") return { kind: "custom", step: toStep(parts[1]) };
  if (["how", "gallery", "checked", "ask", "who"].includes(parts[0] ?? "")) return { kind: "home", section: parts[0] };
  return { kind: "home" };
}

// Fetch the 3D part and the shapes of the first model alongside the first drawing of the page, not after it.
void load3d().catch(() => {});
{
  const route = parseRoute(location.hash);
  if (route.kind !== "custom") askForShapes(route.kind === "scene" ? route.id : HERO_ID);
}

const app = document.getElementById("app")!;
let landing: Landing | null = null;
let explorer: Explorer | null = null;
let customScene: Scene | null = null;

function unmount() {
  landing?.dispose();
  landing = null;
  explorer?.dispose();
  explorer = null;
}

const ask = () =>
  openAsk((scene) => {
    customScene = scene;
    location.hash = "#/custom";
  });

function setTitle(t?: string) {
  document.title = t ? `${t} · ${BRAND}` : `${BRAND}: see how things work, step by step`;
}

function renderRoute() {
  const route = parseRoute(location.hash);
  if (route.kind === "home") {
    if (!landing) {
      unmount();
      landing = mountLanding(app, { openAsk: ask });
    }
    setTitle();
    landing.scrollTo(route.section ?? "");
    return;
  }
  let scene: Scene | undefined;
  let custom = false;
  if (route.kind === "scene") scene = byId(route.id)?.scene;
  else if (customScene) {
    scene = customScene;
    custom = true;
  }
  if (!scene) {
    showNotFound(route.kind === "scene" ? route.id : "custom");
    return;
  }
  if (!explorer) {
    unmount();
    explorer = mountExplorer(app, {
      navigate: (id, step, opts) => {
        const hash = (id === customScene?.id && custom ? "#/custom" : `#/s/${id}`) + (step === WHOLE ? "" : `/${step + 1}`);
        if (opts.replace) {
          history.replaceState(null, "", hash);
          renderRoute();
        } else location.hash = hash;
      },
      openAsk: ask,
      download: (s) => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: "application/json" }));
        const a = h("a", { href: url, download: `${s.id}.json` });
        document.body.append(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },
    });
  }
  explorer.show(scene, route.step, custom);
  setTitle(scene.title);
}

function showNotFound(what: string) {
  unmount();
  app.replaceChildren(
    h(
      "main",
      { class: "notfound" },
      h("h1", {}, "That explainer is not here"),
      h("p", {}, what === "custom" ? "Generated explainers live only in the tab that made them. Make a new one or pick a bundled one." : `There is no explainer called “${what}”.`),
      h("a", { class: "btn primary", href: "#/" }, "Back to the start"),
      h("ul", {}, ...catalog.map((c) => h("li", {}, h("a", { href: `#/s/${c.scene.id}` }, c.scene.title)))),
    ),
  );
}

window.addEventListener("hashchange", renderRoute);
renderRoute();

declare global {
  interface Window {
    __lab: { debug: () => unknown; free: () => unknown; screenOf: (id: string) => { x: number; y: number } | null };
  }
}
window.__lab = { debug: () => explorer?.debug() ?? { route: "home" }, free: () => explorer?.free() ?? null, screenOf: (id) => explorer?.screenOf(id) ?? null };
