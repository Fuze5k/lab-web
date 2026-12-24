import { BRAND } from "../brand";
import { catalog } from "../catalog";
import type { Scene } from "../core/scene";
import { clear, h } from "../dom";
import { load3d, type SceneViewer } from "../viewer/lazy";
import { timelineBar } from "./timeline";

export interface ExplorerHandlers {
  /** Called when the user moves to another bundled scene or step; the router updates the URL. */
  navigate: (sceneId: string, step: number, opts: { replace: boolean }) => void;
  openAsk: () => void;
  download: (scene: Scene) => void;
}

export interface Explorer {
  show: (scene: Scene, step: number, custom: boolean) => void;
  debug: () => unknown;
  free: () => unknown;
  screenOf: (id: string) => { x: number; y: number } | null;
  dispose: () => void;
}

export function mountExplorer(host: HTMLElement, handlers: ExplorerHandlers): Explorer {
  clear(host);
  let scene: Scene | null = null;
  let custom = false;
  let step = 0;
  let selected: string | null = null;

  const stage = h("div", { class: "stage" });
  const tooltip = h("div", { class: "tooltip", hidden: true });
  const partCard = h("div", { class: "part-card", hidden: true, role: "status", "aria-live": "polite" });
  const dots = h("div", { class: "step-dots", role: "tablist", "aria-label": "Steps" });
  const hint = h("div", { class: "stage-hint" }, "Drag to orbit · scroll or pinch to zoom · click a part");
  const resetBtn = h("button", { class: "icon-btn reset", type: "button", title: "Reset view", "aria-label": "Reset view", onclick: () => viewer?.resetView() }, "⟲");
  // Only useful once the view has been moved; until then it would just cover a corner of the model.
  resetBtn.hidden = true;
  const viewerHost = h("div", { class: "viewer-host" });
  const bar3d = timelineBar();
  const controlsBox = h("div", { class: "stage-controls" }, bar3d.el, dots);
  const wait = h("div", { class: "stage-wait" }, "Drawing the model…");
  stage.append(viewerHost, wait, tooltip, hint, resetBtn, partCard, controlsBox);
  /** Keep the model out from under the buttons: measure what they cover and hand it to the camera. */
  const layout = () => {
    const box = stage.getBoundingClientRect();
    if (!box.height) return;
    const covered = box.bottom - controlsBox.getBoundingClientRect().top;
    const hintBox = hint.getBoundingClientRect();
    viewer?.setInsets({ top: hintBox.height ? Math.round(hintBox.bottom - box.top) - 8 : 0, right: 0, bottom: Math.max(0, Math.round(covered) - 6), left: 0 });
    stage.style.setProperty("--covered", `${Math.round(covered)}px`);
  };
  const layoutWatch = new ResizeObserver(layout);
  layoutWatch.observe(stage);
  layoutWatch.observe(controlsBox);
  // The text is on screen first; the model joins as soon as its code has arrived.
  let viewer: SceneViewer | null = null;
  let gone = false;
  /** Put the current scene and step into the viewer. */
  let place = (_sceneChanged: boolean) => {};
  load3d()
    .then(({ SceneViewer: Viewer, models }) => {
      if (gone) return;
      const v = new Viewer(viewerHost, { interactive: true });
      viewer = v;
      v.onSelect = (id) => setSelected(id);
      v.onHover = (id, x, y) => {
        if (!id || !scene) {
          tooltip.hidden = true;
          return;
        }
        tooltip.textContent = scene.parts.find((p) => p.id === id)?.name ?? id;
        tooltip.style.left = `${x + 14}px`;
        tooltip.style.top = `${y + 14}px`;
        tooltip.hidden = false;
      };
      v.onFrame = () => {
        wait.hidden = true;
        if (resetBtn.hidden === v.moved) resetBtn.hidden = !v.moved;
        bar3d.sync();
      };
      place = (sceneChanged) => {
        if (!scene) return;
        if (sceneChanged) {
          v.load(scene, custom ? {} : models[scene.id]);
          bar3d.attach(v.timeline);
          layout();
        }
        v.setStep(step, sceneChanged ? "jump" : "glide");
      };
      place(true);
    })
    .catch(() => {
      wait.textContent = "The 3D model could not be started here. The explanation still works.";
    });

  const sceneSelect = h("select", { class: "scene-select", "aria-label": "Choose an explainer" });
  sceneSelect.addEventListener("change", () => {
    if (sceneSelect.value) handlers.navigate(sceneSelect.value, 0, { replace: false });
  });
  const shareBtn = h("button", { class: "btn ghost", type: "button", onclick: () => void share() }, "Copy link");
  const askBtn = h("button", { class: "btn primary small", type: "button", onclick: () => handlers.openAsk() }, "Ask anything");
  const downloadBtn = h("button", { class: "btn ghost", type: "button", hidden: true, onclick: () => scene && handlers.download(scene) }, "Download JSON");
  const toast = h("div", { class: "toast", hidden: true, role: "status" });

  const bar = h(
    "div",
    { class: "ex-bar" },
    h("a", { class: "back", href: "#/" }, h("span", { class: "back-arrow", "aria-hidden": "true" }, "←"), h("span", {}, BRAND)),
    sceneSelect,
    h("div", { class: "ex-bar-actions" }, shareBtn, downloadBtn, askBtn),
  );

  const stepCount = h("div", { class: "step-count" });
  const stepTitle = h("h2", { class: "step-title" });
  const stepText = h("p", { class: "step-text" });
  const flowChips = h("div", { class: "flow-chips" });
  const prevBtn = h("button", { class: "btn ghost", type: "button", onclick: () => go(step - 1) }, "← Back");
  const nextBtn = h("button", { class: "btn primary", type: "button", onclick: () => go(step + 1) }, "Next →");
  const progress = h("div", { class: "progress" }, h("div", { class: "progress-fill" }));
  const sceneTitle = h("h1", { class: "scene-title" });
  const sceneSummary = h("p", { class: "scene-summary" });
  const partList = h("div", { class: "part-list" });
  const partsHere = h("div", { class: "part-chips" });
  const partsAll = h("details", { class: "all-parts" }, h("summary", {}, "All parts"), partList);

  const panel = h(
    "aside",
    { class: "panel" },
    h("div", { class: "panel-head" }, sceneTitle, sceneSummary),
    progress,
    stepCount,
    stepTitle,
    stepText,
    flowChips,
    h("div", { class: "step-nav" }, prevBtn, nextBtn),
    h("div", { class: "panel-section" }, h("h3", {}, "In this step"), partsHere),
    partsAll,
  );

  host.append(h("div", { class: "explorer" }, bar, h("div", { class: "ex-body" }, stage, panel)), toast);

  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "ArrowRight") go(step + 1);
    else if (e.key === "ArrowLeft") go(step - 1);
    else if (e.key === "Escape") select(null);
  };
  window.addEventListener("keydown", onKey);

  function go(n: number) {
    if (!scene || n < 0 || n >= scene.steps.length) return;
    handlers.navigate(scene.id, n, { replace: true });
  }

  async function share() {
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);
      flash("Link copied");
    } catch {
      flash("Copy the address bar to share");
    }
  }

  let toastTimer = 0;
  function flash(msg: string) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toast.hidden = true), 2200);
  }

  function select(id: string | null) {
    if (viewer) viewer.select(id);
    else setSelected(id);
  }

  function setSelected(id: string | null) {
    selected = id;
    viewer?.setSelected(id);
    renderPartCard();
    renderChips();
  }

  function renderPartCard() {
    if (!scene || !selected) {
      partCard.hidden = true;
      return;
    }
    const p = scene.parts.find((x) => x.id === selected);
    if (!p) {
      partCard.hidden = true;
      return;
    }
    const inStep = scene.steps[step].highlight?.includes(p.id) ?? false;
    clear(partCard);
    partCard.append(
      h("div", { class: "part-card-head" }, h("span", { class: "swatch", style: `background:${p.color}` }), h("strong", {}, p.name), h("button", { class: "icon-btn", type: "button", "aria-label": "Close part card", onclick: () => select(null) }, "×")),
      h("p", {}, p.info),
      ...(inStep ? [h("span", { class: "pill" }, "Highlighted in this step")] : []),
    );
    partCard.hidden = false;
  }

  function partButton(id: string, name: string, color: string) {
    const b = h("button", { class: `chip${selected === id ? " on" : ""}`, type: "button", "data-part": id, onclick: () => select(selected === id ? null : id) }, h("span", { class: "swatch", style: `background:${color}` }), name);
    return b;
  }

  function renderChips() {
    if (!scene) return;
    clear(partsHere);
    const hl = scene.steps[step].highlight;
    const seen = new Set<string>();
    if (hl && hl.length) {
      for (const id of hl) {
        const p = scene.parts.find((x) => x.id === id);
        if (!p || seen.has(p.name)) continue;
        seen.add(p.name);
        partsHere.append(partButton(p.id, p.name, p.color));
      }
    } else partsHere.append(h("span", { class: "muted" }, "Everything is in view."));
    clear(partList);
    const names = new Set<string>();
    for (const p of scene.parts) {
      if (names.has(p.name)) continue;
      names.add(p.name);
      partList.append(partButton(p.id, p.name, p.color));
    }
  }

  function renderStep() {
    if (!scene) return;
    const s = scene.steps[step];
    const total = scene.steps.length;
    stepCount.textContent = `Step ${step + 1} of ${total}`;
    stepTitle.textContent = s.title.replace(/^\d+\.\s*/, "");
    stepText.textContent = s.text;
    (progress.firstElementChild as HTMLElement).style.width = `${((step + 1) / total) * 100}%`;
    prevBtn.disabled = step === 0;
    nextBtn.disabled = step === total - 1;
    nextBtn.textContent = step === total - 1 ? "Done" : "Next →";
    clear(flowChips);
    const seenFlow = new Set<string>();
    for (const id of s.flows ?? []) {
      const f = scene.flows?.find((x) => x.id === id);
      if (f && !seenFlow.has(f.label)) {
        seenFlow.add(f.label);
        flowChips.append(h("span", { class: "flow-chip" }, h("span", { class: "flow-dot", style: `background:${f.color}` }), f.label));
      }
    }
    clear(dots);
    scene.steps.forEach((st, i) => {
      dots.append(
        h("button", { class: `dot${i === step ? " on" : ""}`, type: "button", role: "tab", "aria-selected": String(i === step), "aria-label": `Step ${i + 1}: ${st.title.replace(/^\d+\.\s*/, "")}`, onclick: () => go(i) }, String(i + 1)),
      );
    });
    renderChips();
    renderPartCard();
  }

  function fillSelect() {
    clear(sceneSelect);
    if (custom && scene) sceneSelect.append(h("option", { value: "" }, `✦ ${scene.title}`));
    for (const c of catalog) sceneSelect.append(h("option", { value: c.scene.id }, c.scene.title));
    sceneSelect.value = custom ? "" : (scene?.id ?? "");
  }

  return {
    show(next, nextStep, isCustom) {
      const sceneChanged = scene !== next;
      scene = next;
      custom = isCustom;
      step = Math.max(0, Math.min(next.steps.length - 1, nextStep));
      if (sceneChanged) {
        selected = null;
        fillSelect();
        sceneTitle.textContent = next.title;
        sceneSummary.textContent = next.summary;
        downloadBtn.hidden = !isCustom;
      }
      renderStep();
      place(sceneChanged);
    },
    debug: () => ({ ...viewer?.debug(), selectedUi: selected, stepUi: step, cardOpen: !partCard.hidden }),
    free: () => viewer?.measure() ?? null,
    screenOf: (id) => viewer?.screenOf(id) ?? null,
    dispose() {
      window.removeEventListener("keydown", onKey);
      layoutWatch.disconnect();
      gone = true;
      viewer?.dispose();
      clear(host);
    },
  };
}
