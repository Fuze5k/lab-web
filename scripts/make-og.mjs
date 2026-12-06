// Renders the landing page hero at 1200x630 into public/og.png (the social preview image).
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const server = createServer((req, res) => {
  let f = join(dist, (req.url ?? "/").split("?")[0]);
  if (!existsSync(f) || statSync(f).isDirectory()) f = join(dist, "index.html");
  res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => document.querySelectorAll(".thumb[data-ready]").length === 6, null, { timeout: 30000 });
// hero on step 2 ("The signal moves forward"): flows visible
await page.waitForFunction(() => document.querySelector(".cap-num")?.textContent?.startsWith("2/"), null, { timeout: 10000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: join(root, "public/og.png") });
await browser.close();
server.close();
