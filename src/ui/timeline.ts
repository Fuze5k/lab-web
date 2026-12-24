import { clear, h } from "../dom";
import type { Timeline } from "../models/types";

export interface TimelineBar {
  el: HTMLElement;
  /** Show the bar for a machine, or hide it. */
  attach: (t: Timeline | null) => void;
  /** Follow the machine; called after every drawn frame. */
  sync: () => void;
}

/** A bar with one coloured stretch per phase: shows where the machine is, and turns it by hand when dragged. */
export function timelineBar(): TimelineBar {
  let t: Timeline | null = null;
  let lastAt = -1;
  let lastStatus = "";
  let lastPlaying: boolean | null = null;

  const play = h("button", { class: "tl-play", type: "button", onclick: () => t?.setPlaying(!t.playing()) });
  const segments = h("div", { class: "tl-segments", "aria-hidden": "true" });
  const range = h("input", { class: "tl-range", type: "range", min: "0", max: "1000", step: "1" });
  const knob = h("div", { class: "tl-knob", "aria-hidden": "true" });
  const status = h("div", { class: "tl-status" });
  const el = h("div", { class: "timeline", hidden: true }, h("div", { class: "tl-row" }, play, h("div", { class: "tl-track" }, segments, knob, range)), status);

  range.addEventListener("input", () => {
    if (!t) return;
    t.setPlaying(false);
    t.seek(Number(range.value) / 1000);
  });

  function sync() {
    if (!t) return;
    const at = t.position();
    if (Math.abs(at - lastAt) > 0.0005) {
      lastAt = at;
      knob.style.left = `${at * 100}%`;
      if (document.activeElement !== range || t.playing()) range.value = String(Math.round(at * 1000));
      let end = 0;
      const here = t.segments.findIndex((s) => at < (end += s.span) + 1e-6);
      [...segments.children].forEach((c, i) => c.classList.toggle("on", i === (here < 0 ? t!.segments.length - 1 : here)));
    }
    const line = t.status();
    if (line !== lastStatus) {
      lastStatus = line;
      status.textContent = line;
      range.setAttribute("aria-valuetext", line);
    }
    if (t.playing() !== lastPlaying) {
      lastPlaying = t.playing();
      play.textContent = lastPlaying ? "❚❚" : "▶";
      play.setAttribute("aria-label", lastPlaying ? "Pause" : "Play");
      play.title = lastPlaying ? "Pause" : "Play";
    }
  }

  return {
    el,
    attach(next) {
      t = next;
      lastAt = -1;
      lastStatus = "";
      lastPlaying = null;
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
