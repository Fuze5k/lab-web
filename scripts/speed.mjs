// How soon the text and the first picture appear, and how heavy a frame is, for one or more built sites side by side.
// Usage: node scripts/speed.mjs <name>=<built-site-dir> [<name>=<dir> ...] [--rounds 5] [--only first,weak,strong]
//   first   time to the step's text and to the first WebGL draw on the screen: laptop, processor slowed 4 times, slowed + slow network
//   weak    frames per second with the graphics drawn by the processor (a rough stand-in for a weak graphics chip)
//   strong  frames per second and work per frame on this machine's own graphics chip
// The sites take turns inside every round, so other work on the machine hits them alike. The numbers are medians.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const rounds = Number(opt("rounds", "5"));
const only = opt("only", "first,weak,strong").split(",");
const sites = args.filter((a) => /^[\w-]+=/.test(a)).map((a) => [a.slice(0, a.indexOf("=")), resolve(a.slice(a.indexOf("=") + 1))]);
if (!sites.length) throw new Error("usage: node scripts/speed.mjs main=../main/dist v2=dist [--rounds 5] [--only first,weak,strong]");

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
for (const [name, dir] of sites) servers.set(name, await serve(dir));
const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/** Runs in the page before anything else: notes the first draw that lands on the screen (not in a shadow map or other buffer). */
const watcher = () => {
  const t = (window.__t = { text: 0, picture: 0, frames: 0 });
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
    t.frames++;
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};

async function open(browser, name, hash, { cpu = 1, slowNet = false, size = [1440, 900], dpr = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr });
  // Local pages only: no visit is counted and nothing leaves the machine.
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.addInitScript(watcher);
  const cdp = await ctx.newCDPSession(page);
  if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  if (slowNet) {
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6e6 / 8) * 0.9, uploadThroughput: (750e3 / 8) * 0.9 });
  }
  await page.goto(servers.get(name).base + hash, { waitUntil: "commit" });
  return { ctx, page };
}

const rows = [];
const report = (what, unit, by) => {
  const line = Object.fromEntries([...by].map(([name, v]) => [name, Math.round(median(v) * 10) / 10]));
  rows.push({ what, unit, ...line, spread: [...by].map(([n, v]) => `${n} ${Math.round(Math.min(...v) * 10) / 10}-${Math.round(Math.max(...v) * 10) / 10}`).join(", ") });
  console.log(`${what} (${unit}):`, JSON.stringify(line), "|", rows.at(-1).spread);
};

if (only.includes("first") || only.includes("strong")) {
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
  if (only.includes("strong")) {
    const fps = new Map(sites.map(([n]) => [n, []]));
    for (let r = 0; r < Math.min(rounds, 3); r++)
      for (const [name] of sites) {
        const { ctx, page } = await open(browser, name, "#/s/four-stroke-engine/5");
        await page.waitForTimeout(2500);
        fps.get(name).push(await page.evaluate(() => new Promise((ok) => { const a = window.__t.frames; setTimeout(() => ok((window.__t.frames - a) / 3), 3000); })));
        await ctx.close();
      }
    report("engine: frames per second, this machine's graphics chip (capped at 60)", "fps", fps);
  }
  await browser.close();
}

if (only.includes("weak")) {
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio"] });
  for (const [what, hash] of [["engine", "#/s/four-stroke-engine/5"], ["heat pump", "#/s/heat-pump/3"]]) {
    const fps = new Map(sites.map(([n]) => [n, []]));
    for (let r = 0; r < Math.min(rounds, 3); r++)
      for (const [name] of r % 2 ? [...sites].reverse() : sites) {
        const { ctx, page } = await open(browser, name, hash, { size: [390, 700], dpr: 2 });
        await page.waitForFunction(() => window.__t?.picture, null, { timeout: 60000, polling: 100 });
        // Leave time for the page to notice that it is slow and to lower its quality.
        await page.waitForTimeout(8000);
        fps.get(name).push(await page.evaluate(() => new Promise((ok) => { const a = window.__t.frames; const t = performance.now(); setTimeout(() => ok(((window.__t.frames - a) * 1000) / (performance.now() - t)), 5000); })));
        await ctx.close();
      }
    report(`${what}: frames per second drawn by the processor, 390x700 at 2x`, "fps", fps);
  }
  await browser.close();
}
for (const s of servers.values()) s.close();
