// How soon the text and the first picture appear, and how heavy a frame is, for one or more built sites side by side.
// Usage: node scripts/speed.mjs <name>=<built-site-dir>[?quality=low] [<name>=<dir> ...] [--rounds 5] [--only first,frame]
//   first   time to the step's text and to the first WebGL draw on the screen: laptop, processor slowed 4 times, slowed + slow network
//   frame   work per frame: milliseconds of the graphics chip (its own timer) and of the processor, on this machine.
//           Sixty frames a second on a fast chip say nothing about a slow one; the work per frame can at least be compared.
// The sites take turns inside every round, so other work on the machine hits them alike. The numbers are medians.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const rounds = Number(opt("rounds", "5"));
const only = opt("only", "first,frame").split(",");
const sites = args.filter((a) => /^[\w-]+=/.test(a)).map((a) => {
  const [dir, query] = a.slice(a.indexOf("=") + 1).split("?");
  return [a.slice(0, a.indexOf("=")), resolve(dir), query ? `?${query}` : ""];
});
if (!sites.length) throw new Error("usage: node scripts/speed.mjs main=../main/dist v2=dist [--rounds 5] [--only first,frame]");

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
const packed = new Map();
const serve = (root) =>
  new Promise((ok) => {
    const s = createServer((req, res) => {
      let f = join(root, decodeURIComponent((req.url ?? "/").split("?")[0]));
      if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) f = join(root, "index.html");
      if (!packed.has(f)) packed.set(f, gzipSync(readFileSync(f)));
      res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream", "content-encoding": "gzip" });
      res.end(packed.get(f));
    }).listen(0, "127.0.0.1", () => ok({ base: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() }));
  });
const servers = new Map();
for (const [name, dir, query] of sites) servers.set(name, { ...(await serve(dir)), query });
const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/** Runs in the page before anything else: notes the first draw that lands on the screen (not in a shadow map or other buffer). */
const watcher = () => {
  const t = (window.__t = { text: 0, picture: 0, js: [], gpu: [] });
  const P = WebGL2RenderingContext.prototype;
  const bind = P.bindFramebuffer;
  P.bindFramebuffer = function (target, fb) {
    this.__off = !!fb;
    return bind.call(this, target, fb);
  };
  for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
    const draw = P[name];
    P[name] = function (...a) {
      if (!this.__off && this.canvas.isConnected) t.picture ||= performance.now();
      return draw.apply(this, a);
    };
  }
  const look = () => {
    if (!t.text && document.querySelector(".step-title, .hero h1")?.textContent) t.text = performance.now();
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};

/** Runs in the page before anything else: times every frame that draws, on the processor and on the graphics chip. */
const timer = () => {
  let gl = null;
  let clock = null;
  let draws = 0;
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
    const c = context.call(this, kind, ...a);
    if (kind === "webgl2" && c) clock = (gl = c).getExtension("EXT_disjoint_timer_query_webgl2");
    return c;
  };
  for (const name of ["drawArrays", "drawElements"]) {
    const draw = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...a) {
      draws++;
      return draw.apply(this, a);
    };
  }
  const asked = window.requestAnimationFrame.bind(window);
  const open = [];
  window.requestAnimationFrame = (f) =>
    asked((at) => {
      if (!clock) return f(at);
      const before = draws;
      const q = gl.createQuery();
      gl.beginQuery(clock.TIME_ELAPSED_EXT, q);
      const t0 = performance.now();
      f(at);
      const took = performance.now() - t0;
      gl.endQuery(clock.TIME_ELAPSED_EXT);
      if (draws > before) {
        window.__t.js.push(took);
        open.push(q);
      }
      while (open.length && gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE)) window.__t.gpu.push(gl.getQueryParameter(open.shift(), gl.QUERY_RESULT) / 1e6);
    });
};

async function open(browser, name, hash, { cpu = 1, slowNet = false, size = [1440, 900], dpr = 1, timed = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr });
  // Local pages only: no visit is counted and nothing leaves the machine.
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.addInitScript(watcher);
  if (timed) await page.addInitScript(timer);
  const cdp = await ctx.newCDPSession(page);
  if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  if (slowNet) {
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6e6 / 8) * 0.9, uploadThroughput: (750e3 / 8) * 0.9 });
  }
  await page.goto(servers.get(name).base + servers.get(name).query + hash, { waitUntil: "commit" });
  return { ctx, page };
}

const rows = [];
const report = (what, unit, by) => {
  const line = Object.fromEntries([...by].map(([name, v]) => [name, Math.round(median(v) * 100) / 100]));
  rows.push({ what, unit, ...line, spread: [...by].map(([n, v]) => `${n} ${Math.round(Math.min(...v) * 100) / 100}-${Math.round(Math.max(...v) * 100) / 100}`).join(", ") });
  console.log(`${what} (${unit}):`, JSON.stringify(line), "|", rows.at(-1).spread);
};

{
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--mute-audio"] });
  const cases = [
    ["engine, laptop", "#/s/four-stroke-engine/1", {}],
    ["engine, processor slowed 4 times", "#/s/four-stroke-engine/1", { cpu: 4 }],
    ["engine, slowed 4 times, slow network", "#/s/four-stroke-engine/1", { cpu: 4, slowNet: true }],
    ["heat pump, slowed 4 times", "#/s/heat-pump/1", { cpu: 4 }],
    ["front page, slowed 4 times", "", { cpu: 4 }],
  ];
  if (only.includes("first"))
    for (const [what, hash, how] of cases) {
      const text = new Map(sites.map(([n]) => [n, []]));
      const picture = new Map(sites.map(([n]) => [n, []]));
      for (let r = 0; r < rounds; r++)
        for (const [name] of r % 2 ? [...sites].reverse() : sites) {
          const { ctx, page } = await open(browser, name, hash, how);
          await page.waitForFunction(() => window.__t?.picture && window.__t.text, null, { timeout: 30000, polling: 50 });
          const t = await page.evaluate(() => window.__t);
          text.get(name).push(t.text);
          picture.get(name).push(t.picture);
          await ctx.close();
        }
      report(`${what}: text`, "ms", text);
      report(`${what}: first picture`, "ms", picture);
    }
  if (only.includes("frame"))
    for (const [what, hash] of [["engine", "#/s/four-stroke-engine/5"], ["heat pump", "#/s/heat-pump/5"]]) {
      const gpu = new Map(sites.map(([n]) => [n, []]));
      const js = new Map(sites.map(([n]) => [n, []]));
      for (let r = 0; r < Math.min(rounds, 3); r++)
        for (const [name] of r % 2 ? [...sites].reverse() : sites) {
          const { ctx, page } = await open(browser, name, hash, { size: [430, 932], dpr: 3, timed: true });
          await page.waitForTimeout(6500);
          const t = await page.evaluate(() => ({ js: window.__t.js.slice(40), gpu: window.__t.gpu.slice(40) }));
          if (t.gpu.length) gpu.get(name).push(median(t.gpu));
          if (t.js.length) js.get(name).push(median(t.js));
          await ctx.close();
        }
      report(`${what}, 430x932 at 3x: graphics chip per frame`, "ms", gpu);
      report(`${what}, 430x932 at 3x: processor per frame`, "ms", js);
    }
  await browser.close();
}
for (const s of servers.values()) s.close();
