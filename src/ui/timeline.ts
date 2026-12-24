import { clear, h } from "../dom";
import type { Timeline } from "../models/types";

export interface TimelineBar {
  el: HTMLElement;
  /** Show the bar for a machine, or hide it. */
  attach: (t: Timeline | null) => void;
  /** Follow the machine; called after every drawn frame. */
  sync: () => void;
}

export interface TimelineHandlers {
  /** The visitor moved the machine to this place, 0..1. */
  onHand: (position: number) => void;
  /** "Play" was pressed in a step where nothing moves. */
  onward: () => void;
}

/** A bar with one coloured stretch per phase: shows where the machine is, and turns it by hand when dragged. */
export function timelineBar({ onHand, onward }: TimelineHandlers): TimelineBar {
  let t: Timeline | null = null;
  let lastAt = -1;
  let lastStatus = "";
  let lastPlay = "";
  let lastWords = 0;
  let lastOn = -1;

  const play = h("button", {
    class: "tl-play",
    type: "button",
    onclick: () => {
      if (t?.resting()) onward();
      else t?.setPlaying(!t.playing());
    },
  });
  const segments = h("div", { class: "tl-segments", "aria-hidden": "true" });
  const range = h("input", { class: "tl-range", type: "range", min: "0", max: "1000", step: "1" });
  // The rail is as wide as the bar and slides as a whole: moving it costs no layout.
  const rail = h("div", { class: "tl-rail", "aria-hidden": "true" }, h("div", { class: "tl-knob" }));
  const status = h("div", { class: "tl-status" });
  const el = h("div", { class: "timeline", hidden: true }, h("div", { class: "tl-row" }, play, h("div", { class: "tl-track" }, segments, h("div", { class: "tl-line", "aria-hidden": "true" }), rail, range)), status);

  range.addEventListener("input", () => {
    if (!t) return;
    const at = Number(range.value) / 1000;
    t.setPlaying(false);
    t.seek(at);
    onHand(at);
  });

  function sync() {
    if (!t) return;
    const at = t.position();
    if (Math.abs(at - lastAt) > 0.0005) {
      lastAt = at;
      rail.style.transform = `translateX(${(at * 100).toFixed(2)}%)`;
      let end = 0;
      const here = t.segments.findIndex((s) => at < (end += s.span) + 1e-6);
      const on = here < 0 ? t.segments.length - 1 : here;
      if (on !== lastOn) [...segments.children].forEach((c, i) => c.classList.toggle("on", i === on));
      lastOn = on;
    }
    // Words change ten times a second at most: more cannot be read, and each change makes the browser lay out text.
    const now = performance.now();
    const line = t.status();
    if (line !== lastStatus && (now - lastWords > 100 || !t.playing())) {
      lastWords = now;
      if (document.activeElement !== range || t.playing()) range.value = String(Math.round(at * 1000));
      lastStatus = line;
      status.textContent = line;
      range.setAttribute("aria-valuetext", line);
    }
    const does = t.playing() ? "Pause" : t.resting() ? "Play the next step" : "Play";
    if (does !== lastPlay) {
      lastPlay = does;
      play.textContent = does === "Pause" ? "❚❚" : "▶";
      play.setAttribute("aria-label", does);
      play.title = does;
    }
  }

  return {
    el,
    attach(next) {
      t = next;
      lastAt = -1;
      lastStatus = "";
      lastPlay = "";
      lastOn = -1;
      el.hidden = !t;
      clear(segments);
      if (!t) return;
      range.setAttribute("aria-label", t.label);
      range.title = t.label;
      for (const s of t.segments) segments.append(h("span", { class: "tl-seg", style: `flex:${s.span};--c:${s.color}` }, h("span", {}, s.label), s.mark ? h("span", { class: "tl-mark" }, s.mark) : null));
      sync();
    },
    sync,
  };
}
