import { BRAND } from "../brand";
import { after, byId, catalog } from "../catalog";
import type { Scene, Step } from "../core/scene";
import { WHOLE } from "../core/steps";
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
  /** Counted from 0; WHOLE comes first: everything at work, then the steps. */
  let step = WHOLE;
  let selected: string | null = null;
  /** The text is changing because the visitor turned the machine: the machine itself must stay where it is. */
  let byHand = false;
  let seenOne = false;
  /** Panel below the model instead of beside it (the same width as in style.css). */
  const narrow = window.matchMedia("(max-width: 760px)");

  const stage = h("div", { class: "stage" });
  const tooltip = h("div", { class: "tooltip", hidden: true });
  const partCard = h("div", { class: "part-card", hidden: true, role: "status", "aria-live": "polite" });
  const dots = h("div", { class: "step-dots", role: "tablist", "aria-label": "Steps" });
  const hint = h("div", { class: "stage-hint" }, h("span", { class: "for-mouse" }, "Drag to turn · scroll to zoom · click a part"), h("span", { class: "for-touch" }, "Drag to turn · tap a part"));
  const resetBtn = h("button", { class: "icon-btn reset", type: "button", title: "Reset view", "aria-label": "Reset view", onclick: () => viewer?.resetView() }, "⟲");
  // Only useful once the view has been moved; until then it would just cover a corner of the model.
  resetBtn.hidden = true;
  const viewerHost = h("div", { class: "viewer-host" });
  // On a phone the hint has done its work after the first touch. It only turns invisible: the model must not jump.
  viewerHost.addEventListener("pointerdown", () => hint.classList.add("read"), { once: true });
  const bar3d = timelineBar({
    onHand(position) {
      const t = viewer?.timeline;
      const fits = t ? t.stepAt(position, step) : step;
      if (fits === step) return;
      byHand = true;
      go(fits);
      byHand = false;
    },
    onward: () => go(step + 1),
  });
  const controlsBox = h("div", { class: "stage-controls" }, bar3d.el);
  const wait = h("div", { class: "stage-wait" }, "Drawing the model…");
  stage.append(viewerHost, wait, tooltip, hint, resetBtn, partCard, controlsBox);
  /** Keep the model out from under the buttons: measure what they cover and hand it to the camera. */
  const layout = () => {
    const box = stage.getBoundingClientRect();
    if (!box.height) return;
    const covered = controlsBox.offsetHeight ? box.bottom - controlsBox.getBoundingClientRect().top : 0;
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
    .then(({ SceneViewer: Viewer, lookOf }) => {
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
      let shown: Scene | null = null;
      const fail = () => {
        wait.hidden = false;
        wait.textContent = "The 3D model could not be started here. The explanation still works.";
      };
      place = (sceneChanged) => {
        const now = scene;
        if (!now) return;
        if (!sceneChanged) {
          // Still waiting for the shapes: the model will come up at the right step by itself.
          if (shown === now) v.setStep(step, byHand ? "hand" : "glide");
          return;
        }
        const draw = (look?: Parameters<typeof v.load>[1]) => {
          if (gone || scene !== now) return;
          v.load(now, look);
          shown = now;
          bar3d.attach(v.timeline);
          layout();
          v.setStep(step, "jump");
        };
        if (custom) draw();
        else lookOf(now.id).then(draw).catch(fail);
      };
      place(true);
    })
    .catch(() => {
      wait.textContent = "The 3D model could not be started here. The explanation still works.";
    });

  const sceneSelect = h("select", { class: "scene-select", "aria-label": "Choose an explainer" });
  sceneSelect.addEventListener("change", () => {
    if (sceneSelect.value) handlers.navigate(sceneSelect.value, WHOLE, { replace: false });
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
  const stepHead = h("div", { class: "step-head" }, dots, stepCount);
  const stepTitle = h("h2", { class: "step-title" });
  const stepText = h("p", { class: "step-text" });
  const flowChips = h("div", { class: "flow-chips" });
  const prevBtn = h("button", { class: "btn ghost", type: "button", onclick: () => go(step - 1) }, "← Back");
  const nextBtn = h("button", { class: "btn primary", type: "button", onclick: () => onward() }, "Next →");
  const stepNav = h("div", { class: "step-nav" }, prevBtn, nextBtn);
  const stepBlock = h("div", { class: "step-block" }, stepTitle, stepText, flowChips);
  const sceneTitle = h("h1", { class: "scene-title" });
  const sceneSummary = h("p", { class: "scene-summary" });
  const partList = h("div", { class: "part-list" });
  const partsHere = h("div", { class: "part-chips" });
  const partsBlock = h("div", { class: "panel-section" }, h("h3", {}, "In this step"), partsHere);
  const partsAll = h("details", { class: "all-parts" }, h("summary", {}, "All parts"), partList);

  const panel = h(
    "aside",
    { class: "panel" },
    h("div", { class: "panel-head" }, sceneTitle, sceneSummary),
    stepHead,
    stepBlock,
    stepNav,
    partsBlock,
    partsAll,
  );

  const page = h("div", { class: "explorer" }, bar, h("div", { class: "ex-body" }, stage, panel));
  host.append(page, toast);

  /**
   * On a phone the model, the step's text and the buttons share the first screen. The model gets the height that the
   * longest text of this explainer leaves, so nothing is covered and the buttons stay in one place from step to step.
   */
  const fitFirstScreen = () => {
    // Beside the model there is room enough; and the card's home depends on the layout.
    (narrow.matches ? stepBlock : stage).append(partCard);
    if (!narrow.matches || !scene) {
      page.style.removeProperty("--text");
      page.style.removeProperty("--below");
      return;
    }
    const probe = h("div", { class: "step-probe", "aria-hidden": "true" }, ...[wholeOf(scene), ...scene.steps].map((s) => h("div", { class: "step-block" }, h("h2", { class: "step-title" }, titleOf(s)), h("p", { class: "step-text" }, s.text), h("div", { class: "flow-chips" }, ...chipsOf(s)))));
    panel.append(probe);
    const text = Math.max(...[...probe.children].map((c) => (c as HTMLElement).offsetHeight));
    probe.remove();
    page.style.setProperty("--text", `${text}px`);
    page.style.setProperty("--below", `${bar.offsetHeight + stepHead.offsetHeight + text + stepNav.offsetHeight}px`);
  };
  let fittedTo = 0;
  const widthWatch = new ResizeObserver(() => {
    if (panel.clientWidth === fittedTo) return;
    fittedTo = panel.clientWidth;
    fitFirstScreen();
  });
  widthWatch.observe(panel);

  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "ArrowRight") go(step + 1);
    else if (e.key === "ArrowLeft") go(step - 1);
    else if (e.key === "Escape") select(null);
  };
  window.addEventListener("keydown", onKey);

  /** To the next step; after the last one, to the next explainer (a generated one starts over). */
  function onward() {
    if (!scene) return;
    if (step < scene.steps.length - 1) go(step + 1);
    else if (custom) go(WHOLE);
    else handlers.navigate(after(scene.id).scene.id, WHOLE, { replace: false });
  }

  function go(n: number) {
    if (!scene || n < WHOLE || n >= scene.steps.length) return;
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
    // The list of parts is below the first screen on a phone; the part and its card are on it.
    if (id && narrow.matches) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setSelected(id: string | null) {
    selected = id;
    viewer?.setSelected(id);
    renderPartCard();
    renderChips();
  }

  function renderPartCard() {
    const p = scene?.parts.find((x) => x.id === selected);
    // On a phone the card takes the place of the step's text, so that it never covers the part it is about.
    stepBlock.classList.toggle("card-open", !!p);
    if (!scene || !p) {
      partCard.hidden = true;
      return;
    }
    const inStep = scene.steps[step]?.highlight?.includes(p.id) ?? false;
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
    partsBlock.hidden = step === WHOLE;
    const hl = scene.steps[step]?.highlight;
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

  /** What stands beside the whole thing at work; a generated explainer has only its summary for that. */
  function wholeOf(s: Scene): Step {
    const words = (!custom && byId(s.id)?.whole) || { title: "The whole thing", text: s.summary };
    const shown = new Set(s.steps.flatMap((x) => x.flows ?? []));
    return { ...words, flows: (s.flows ?? []).filter((f) => shown.has(f.id)).map((f) => f.id) };
  }

  function titleOf(s: Step) {
    return s.title.replace(/^\d+\.\s*/, "");
  }

  /** What the coloured arrows of a step are; paths with the same label count once. */
  function chipsOf(s: Step) {
    const seen = new Set<string>();
    return (s.flows ?? []).flatMap((id) => {
      const f = scene?.flows?.find((x) => x.id === id);
      if (!f || seen.has(f.label)) return [];
      seen.add(f.label);
      return [h("span", { class: "flow-chip" }, h("span", { class: "flow-dot", style: `background:${f.color}` }), f.label)];
    });
  }

  function renderStep() {
    if (!scene) return;
    const whole = step === WHOLE;
    const s = whole ? wholeOf(scene) : scene.steps[step];
    const total = scene.steps.length;
    stepCount.textContent = whole ? "" : `Step ${step + 1} of ${total}`;
    stepTitle.textContent = titleOf(s);
    stepText.textContent = s.text;
    prevBtn.disabled = whole;
    const last = step === total - 1;
    nextBtn.textContent = whole ? "Step by step →" : !last ? "Next →" : custom ? "Start again" : `Next: ${after(scene.id).short} →`;
    stepNav.classList.toggle("last", last && !custom);
    flowChips.replaceChildren(...chipsOf(s));
    // Kept, not rebuilt: a number that was just pressed keeps the keyboard's focus.
    if (dots.childElementCount !== total + 1) dots.replaceChildren(...[WHOLE, ...scene.steps.keys()].map((n) => h("button", { class: "dot", type: "button", role: "tab", onclick: () => go(n) }, n === WHOLE ? "All" : String(n + 1))));
    [...dots.children].forEach((d, i) => {
      const n = i + WHOLE;
      d.className = `dot${n === WHOLE ? " all" : ""}${n === step ? " on" : n < step ? " past" : ""}`;
      d.setAttribute("aria-selected", String(n === step));
      d.setAttribute("aria-label", n === WHOLE ? `All at work: ${wholeOf(scene!).title}` : `Step ${n + 1}: ${titleOf(scene!.steps[n])}`);
    });
    renderChips();
    renderPartCard();
  }

  function fillSelect() {
    clear(sceneSelect);
    if (custom && scene) sceneSelect.append(h("option", { value: "" }, `✦ ${scene.title}`));
    for (const c of catalog) sceneSelect.append(h("option", { value: c.scene.id }, c.short));
    sceneSelect.value = custom ? "" : (scene?.id ?? "");
  }

  return {
    show(next, nextStep, isCustom) {
      const sceneChanged = scene !== next;
      const before = step;
      scene = next;
      custom = isCustom;
      step = Math.max(WHOLE, Math.min(next.steps.length - 1, nextStep));
      if (sceneChanged) {
        selected = null;
        fillSelect();
        sceneTitle.textContent = next.title;
        sceneSummary.textContent = next.summary;
        downloadBtn.hidden = !isCustom;
        // Not on the first visit: the page is at the top already, and asking costs a layout.
        if (seenOne) window.scrollTo({ top: 0, behavior: "instant" });
        seenOne = true;
      }
      // On a phone an open card would hide the text of the new step.
      if (step !== before && selected && narrow.matches) select(null);
      renderStep();
      if (sceneChanged) fitFirstScreen();
      place(sceneChanged);
    },
    debug: () => ({ ...viewer?.debug(), selectedUi: selected, stepUi: step, cardOpen: !partCard.hidden }),
    free: () => viewer?.measure() ?? null,
    screenOf: (id) => viewer?.screenOf(id) ?? null,
    dispose() {
      window.removeEventListener("keydown", onKey);
      layoutWatch.disconnect();
      widthWatch.disconnect();
      gone = true;
      viewer?.dispose();
      clear(host);
    },
  };
}
