// Stills of scenes at several window sizes, for looking at them (not a pass/fail check; that is verify.mjs).
// Usage: node scripts/stills.mjs <built-site-dir> <out-dir> [--scenes a,b] [--steps 0,1,3] [--sizes 1440x900,390x844] [--turn 150,20] [--jpg]
//   --steps  0 is the whole thing at work, before the steps
//   --turn   drag the model this far (pixels right, pixels down) before the picture is taken
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright-core";

const [dist, out, ...rest] = process.argv.slice(2);
if (!dist || !out) throw new Error("usage: node scripts/stills.mjs <built-site-dir> <out-dir> [options]");
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : fallback;
};
const ALL = { "heat-pump": 5, "four-stroke-engine": 5, "pin-tumbler-lock": 4, "hydro-dam": 5, "greenhouse-effect": 5, "neural-network": 5 };
const scenes = opt("scenes", Object.keys(ALL).join(",")).split(",");
const steps = opt("steps", "all");
const sizes = opt("sizes", "1440x900,1920x1080,390x844").split(",").map((s) => s.split("x").map(Number));
const wait = Number(opt("wait", "1500"));
const jpg = rest.includes("--jpg");
const landing = rest.includes("--landing");
const turn = opt("turn", "")
  .split(",")
  .filter(Boolean)
  .map(Number);
// Full quality however busy the machine is.
const query = "?quality=full";

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
const root = resolve(dist);
const server = createServer((req, res) => {
  let f = join(root, decodeURIComponent((req.url ?? "/").split("?")[0]));
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) f = join(root, "index.html");
  res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--mute-audio"] });
const problems = [];
try {
  for (const [w, hgt] of sizes) {
    const phone = w < 760;
    const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
    // Local pages only: no visit is counted and nothing leaves the machine.
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    const page = await ctx.newPage();
    page.on("pageerror", (e) => problems.push(`${w}x${hgt} ${e.message}`));
    const shot = async (name) => page.screenshot({ path: join(out, `${name}-${w}x${hgt}.${jpg ? "jpg" : "png"}`), ...(jpg ? { type: "jpeg", quality: 82 } : {}) });
    if (landing) {
      await page.goto(base + query);
      await page.waitForTimeout(2600);
      await shot("landing");
      // Pictures in the gallery are drawn when it comes near the screen.
      await page.evaluate(() => document.querySelector(".gallery-grid").scrollIntoView({ block: "start", behavior: "instant" }));
      await page.waitForFunction(() => document.querySelectorAll(".thumb[data-ready]").length === 6, null, { timeout: 30000 });
      await page.waitForTimeout(300);
      await shot("landing-gallery");
    }
    for (const id of scenes) {
      const list = steps === "all" ? Array.from({ length: ALL[id] + 1 }, (_, i) => i) : steps.split(",").map(Number).filter((s) => s <= ALL[id]);
      for (const s of list) {
        await page.goto("about:blank");
        await page.goto(`${base}${query}#/s/${id}${s ? `/${s}` : ""}`);
        await page.waitForFunction(() => document.querySelector(".stage-wait")?.hidden, null, { timeout: 30000 });
        await page.waitForTimeout(wait);
        if (turn.length) {
          const box = await page.locator(".viewer-canvas").boundingBox();
          const [x, y] = [box.x + box.width * 0.3, box.y + box.height * 0.4];
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x + turn[0], y + (turn[1] ?? 0), { steps: 10 });
          await page.mouse.up();
          await page.waitForTimeout(900);
        }
        await shot(`${id}-${s}`);
      }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(problems.length ? `page errors:\n${problems.join("\n")}` : "no page errors");
