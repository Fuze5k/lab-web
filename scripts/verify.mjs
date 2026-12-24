// End-to-end check in a real (headless) Chrome against the built site in dist/.
// Usage: npm run build && npm run verify      Writes screenshots and verify-report.json to evidence/.
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const evidence = join(root, "evidence");
mkdirSync(evidence, { recursive: true });
if (!existsSync(join(dist, "index.html"))) throw new Error("dist/ is missing: run `npm run build` first");

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  let file = join(dist, path === "/" ? "index.html" : path);
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, "index.html");
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;

const results = [];
const problems = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  -> " + detail : ""}`);
  if (!ok) problems.push(name);
}

const SCENES = {
  "heat-pump": 5,
  "four-stroke-engine": 5,
  "pin-tumbler-lock": 4,
  "hydro-dam": 5,
  "greenhouse-effect": 5,
  "neural-network": 5,
};

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

function watch(page, sink) {
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") sink.push(`${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => sink.push(`pageerror: ${e.message}`));
}

/** Distinct-colour count of a screenshot, computed inside the page: a blank canvas has very few. */
async function pixelRichness(page, buf) {
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 16) seen.add(((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3));
    return seen.size;
  }, buf.toString("base64"));
}

const dbg = (page) => page.evaluate(() => window.__lab.debug());
const settle = (page, ms = 1500) => page.waitForTimeout(ms);

try {
  // ---------- desktop ----------
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  const errors = [];
  watch(page, errors);

  await page.goto(base);
  await page.waitForSelector(".thumb[data-ready]", { timeout: 20000 });
  await page.waitForFunction(() => document.querySelectorAll(".thumb[data-ready]").length === 6, null, { timeout: 30000 });
  await settle(page, 800);
  const thumbs = await page.locator(".thumb[data-ready]").count();
  check("landing: six gallery thumbnails rendered from the real scenes", thumbs === 6, `${thumbs}/6`);
  const heroShot = await page.locator(".hero-stage").screenshot();
  const rich = await pixelRichness(page, heroShot);
  check("landing: hero 3D canvas is not blank", rich > 60, `${rich} distinct colours`);
  await page.screenshot({ path: join(evidence, "landing-desktop.png") });
  await page.screenshot({ path: join(evidence, "landing-desktop-full.png"), fullPage: true });
  const heroCaption1 = await page.locator(".hero-caption .cap-title").textContent();
  await page.waitForTimeout(4600);
  const heroCaption2 = await page.locator(".hero-caption .cap-title").textContent();
  check("landing: hero cycles through the steps", heroCaption1 !== heroCaption2, `${heroCaption1} -> ${heroCaption2}`);
  const thumbUrl = await page.locator(".thumb[data-ready]").first().evaluate((el) => getComputedStyle(el).backgroundImage.slice(0, 40));
  check("landing: thumbnails are images", thumbUrl.startsWith("url("), thumbUrl);

  // gallery link opens the right scene and step 1
  await page.locator(".gcard").nth(2).click();
  await settle(page);
  let d = await dbg(page);
  check("gallery card opens its scene at step 1", d.scene === "pin-tumbler-lock" && d.step === 0 && page.url().endsWith("#/s/pin-tumbler-lock/1"), `${d.scene} step ${d.step} ${page.url().split("#")[1]}`);

  // ---------- every scene, every step ----------
  for (const [id, n] of Object.entries(SCENES)) {
    for (let s = 1; s <= n; s++) {
      await page.goto(`${base}#/s/${id}/${s}`);
      await page.reload();
      await page.waitForSelector(".viewer-canvas");
      await settle(page, 1700);
      d = await dbg(page);
      const shot = await page.locator(".stage").screenshot({ path: join(evidence, `${id}-step${s}.png`) });
      const richStage = await pixelRichness(page, shot);
      const title = await page.locator(".step-title").textContent();
      const countText = await page.locator(".step-count").textContent();
      const ok = d.scene === id && d.step === s - 1 && richStage > 80 && countText?.includes(`Step ${s} of ${n}`) && !!title;
      check(`scene ${id} step ${s}/${n} renders (URL -> scene+step, canvas has content)`, ok, `title="${title}", ${richStage} colours, highlighted=${d.highlighted.length}, flows=${d.activeFlows.join("+") || "-"}`);
    }
  }

  // ---------- dimming and highlight on a known step ----------
  await page.goto(`${base}#/s/heat-pump/2`);
  await page.reload();
  await settle(page, 1800);
  d = await dbg(page);
  check("step highlights the named part and dims the others", d.highlighted.join() === "compressor" && d.opacities.compressor === 1 && d.opacities.valve < 0.2, `compressor=${d.opacities.compressor}, valve=${d.opacities.valve}`);

  // ---------- moves accumulate forward and reset when going back ----------
  await page.goto(`${base}#/s/pin-tumbler-lock/1`);
  await page.reload();
  await settle(page, 1200);
  const y1 = (await dbg(page)).positions.keypin1;
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await settle(page, 1800);
  d = await dbg(page);
  const y3 = d.positions.keypin1;
  check("keyboard right x2 -> step 3, URL follows, key pin lifted", d.step === 2 && page.url().endsWith("/3") && y3[1] > y1[1] + 0.005, `y ${y1[1]} -> ${y3[1]}`);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await settle(page, 1800);
  const yBack = (await dbg(page)).positions.keypin1;
  check("going back resets the moves", Math.abs(yBack[1] - y1[1]) < 0.002, `y ${y1[1]} -> ${yBack[1]}`);

  // ---------- buttons, dots, progress ----------
  await page.getByRole("button", { name: "Next →" }).click();
  await settle(page, 400);
  check("Next button advances and updates the hash", (await dbg(page)).step === 1 && page.url().endsWith("/2"));
  await page.getByRole("tab", { name: /Step 4/ }).click();
  await settle(page, 400);
  check("step dot jumps to its step", (await dbg(page)).step === 3 && page.url().endsWith("/4"));
  check("last step disables Next", await page.getByRole("button", { name: "Done" }).isDisabled());

  // ---------- clamping and bad routes ----------
  await page.goto(`${base}#/s/hydro-dam/99`);
  await page.reload();
  await settle(page, 1200);
  check("step beyond the end clamps to the last step", (await dbg(page)).step === 4);
  await page.goto(`${base}#/s/no-such-thing/1`);
  await page.reload();
  await settle(page, 400);
  check("unknown scene shows a clear not-found page", (await page.locator(".notfound h1").textContent())?.includes("not here"));
  await page.screenshot({ path: join(evidence, "not-found.png") });

  // ---------- orbit and click-to-select with the mouse ----------
  await page.goto(`${base}#/s/four-stroke-engine/3`);
  await page.reload();
  await settle(page, 1800);
  const cam0 = (await dbg(page)).camera;
  await page.mouse.move(400, 450);
  await page.mouse.down();
  await page.mouse.move(520, 430, { steps: 8 });
  await page.mouse.up();
  await settle(page, 600);
  const cam1 = (await dbg(page)).camera;
  check("mouse drag orbits the camera", Math.hypot(cam1[0] - cam0[0], cam1[2] - cam0[2]) > 0.05, `${cam0} -> ${cam1}`);
  await page.getByRole("button", { name: "Reset view" }).click();
  await settle(page, 1200);
  const cam2 = (await dbg(page)).camera;
  check("reset view returns the camera", Math.hypot(cam2[0] - cam0[0], cam2[1] - cam0[1], cam2[2] - cam0[2]) < 0.05, `${cam2}`);
  const wheelBefore = (await dbg(page)).camera;
  await page.mouse.move(400, 450);
  await page.mouse.wheel(0, -600);
  await settle(page, 800);
  const wheelAfter = (await dbg(page)).camera;
  check("mouse wheel zooms", Math.hypot(...wheelAfter) < Math.hypot(...wheelBefore) - 0.05, `${Math.hypot(...wheelBefore).toFixed(2)} -> ${Math.hypot(...wheelAfter).toFixed(2)}`);
  await page.getByRole("button", { name: "Reset view" }).click();
  await settle(page, 1200);

  const spark = await page.evaluate(() => window.__lab.screenOf("spark"));
  await page.mouse.click(spark.x, spark.y);
  await settle(page, 500);
  d = await dbg(page);
  const cardName = await page.locator(".part-card strong").textContent().catch(() => null);
  check("clicking a part in the 3D view opens its card", d.selected === "spark" && cardName === "Spark plug", `selected=${d.selected} card=${cardName}`);
  await page.screenshot({ path: join(evidence, "part-card-desktop.png") });
  await page.keyboard.press("Escape");
  await settle(page, 300);
  check("Escape closes the part card", (await dbg(page)).selected === null && (await page.locator(".part-card").isHidden()));
  await page.getByRole("button", { name: "Exhaust valve" }).first().click().catch(() => {});
  await page.locator("details.all-parts summary").click();
  await page.locator(".part-list .chip", { hasText: "Crankshaft" }).click();
  await settle(page, 300);
  check("part list chip selects a part and opens its card", (await dbg(page)).selected === "crank" && (await page.locator(".part-card strong").textContent()) === "Crankshaft");

  // ---------- share ----------
  await page.getByRole("button", { name: "Copy link" }).click();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  check("Copy link puts the step URL on the clipboard", clip === page.url() && clip.endsWith("#/s/four-stroke-engine/3"), clip);

  // ---------- scene switcher ----------
  await page.locator(".scene-select").selectOption("greenhouse-effect");
  await settle(page, 1500);
  d = await dbg(page);
  check("scene switcher loads another scene at step 1", d.scene === "greenhouse-effect" && d.step === 0 && page.url().endsWith("#/s/greenhouse-effect/1"), `${d.scene}`);

  // ---------- browser back goes to the previous scene ----------
  await page.goBack();
  await settle(page, 1500);
  check("browser back returns to the previous scene", (await dbg(page)).scene === "four-stroke-engine", `${(await dbg(page)).scene}`);

  // ---------- Ask anything: mocked API (invalid -> repaired) ----------
  const FAKE_KEY = "sk-ant-test-key-1234567890";
  const heatPump = JSON.parse(readFileSync(join(root, "src/core/example-scene.json"), "utf8"));
  const broken = { ...heatPump, id: "Bad Id", title: "Mock fridge" };
  const fixed = { ...heatPump, id: "mock-fridge", title: "Mock fridge: how a refrigerator works" };
  const apiCalls = [];
  const reply = (scene) => JSON.stringify({ id: "msg_1", type: "message", role: "assistant", stop_reason: "end_turn", content: [{ type: "text", text: "Here you go:\n```json\n" + JSON.stringify(scene) + "\n```" }] });
  await page.route("https://api.anthropic.com/v1/messages", async (route) => {
    const req = route.request();
    apiCalls.push({ headers: req.headers(), body: JSON.parse(req.postData() ?? "{}") });
    const n = apiCalls.length;
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: reply(n === 1 ? broken : fixed) });
  });
  await page.goto(`${base}#/s/heat-pump/1`);
  await page.reload();
  await page.getByRole("button", { name: "Ask anything" }).first().click();
  await page.locator("dialog[open]").waitFor();
  await page.screenshot({ path: join(evidence, "ask-dialog.png") });
  await page.locator("#ask-key").fill(FAKE_KEY);
  await page.locator("#ask-topic").fill("How does a refrigerator work?");
  await page.getByRole("button", { name: "Generate explainer" }).click();
  await page.waitForFunction(() => location.hash === "#/custom/1", null, { timeout: 15000 });
  await settle(page, 1500);
  d = await dbg(page);
  check("Ask (mocked API): invalid scene -> one repair round -> rendered", apiCalls.length === 2 && d.scene === "mock-fridge", `calls=${apiCalls.length}, scene=${d.scene}`);
  const second = apiCalls[1]?.body.messages ?? [];
  check("Ask: repair request carries the validator's exact issue", second.length === 3 && /\$\.id: id must match/.test(second[2].content), second[2]?.content?.slice(0, 120));
  check("Ask: request goes to api.anthropic.com with the key header and browser-access header", apiCalls[0].headers["x-api-key"] === FAKE_KEY && apiCalls[0].headers["anthropic-dangerous-direct-browser-access"] === "true" && apiCalls[0].body.model === "claude-sonnet-5-5", `model=${apiCalls[0].body.model}`);
  const leak = await page.evaluate((k) => ({
    local: JSON.stringify(localStorage).includes(k),
    session: JSON.stringify(sessionStorage).includes(k),
    cookie: document.cookie.includes(k),
    url: location.href.includes(k),
    text: document.body.innerText.includes(k),
    html: document.documentElement.innerHTML.includes(k),
  }), FAKE_KEY);
  check("Ask: the key is not in storage, cookies, URL or page", !Object.values(leak).some(Boolean), JSON.stringify(leak));
  await page.screenshot({ path: join(evidence, "ask-generated-scene.png") });
  check("generated scene shows Download JSON", await page.getByRole("button", { name: "Download JSON" }).isVisible());
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download JSON" }).click()]);
  check("downloaded file is the scene JSON", dl.suggestedFilename() === "mock-fridge.json", dl.suggestedFilename());
  await page.reload();
  await settle(page, 500);
  check("generated scene does not survive a reload (memory only), page says so", (await page.locator(".notfound p").textContent())?.includes("only in the tab"));

  // ---------- Ask: gives up after the repair round, nothing rendered ----------
  apiCalls.length = 0;
  await page.unroute("https://api.anthropic.com/v1/messages");
  await page.route("https://api.anthropic.com/v1/messages", async (route) => {
    apiCalls.push(1);
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: reply(broken) });
  });
  await page.goto(`${base}#/s/heat-pump/1`);
  await page.reload();
  await page.getByRole("button", { name: "Ask anything" }).first().click();
  await page.locator("#ask-key").fill(FAKE_KEY);
  await page.locator("#ask-topic").fill("Anything");
  await page.getByRole("button", { name: "Generate explainer" }).click();
  await page.waitForFunction(() => document.querySelector(".ask-status.err"), null, { timeout: 15000 });
  const failMsg = await page.locator(".ask-status").textContent();
  check("Ask: two invalid answers -> error shown, nothing rendered", apiCalls.length === 2 && /could not produce a valid scene/.test(failMsg) && (await page.evaluate(() => location.hash)) === "#/s/heat-pump/1" && (await page.locator(".ask-issues").isVisible()), failMsg);
  await page.screenshot({ path: join(evidence, "ask-failed.png") });
  await page.unroute("https://api.anthropic.com/v1/messages");

  // ---------- Ask: the real endpoint answers a browser request (bogus key) ----------
  let realOk = false;
  let realDetail = "";
  try {
    await page.locator("#ask-key").fill("sk-ant-api03-this-is-not-a-real-key");
    await page.locator("#ask-topic").fill("Real endpoint reachability check");
    await page.getByRole("button", { name: "Generate explainer" }).click();
    await page.waitForFunction(() => /rejected|Network problem|Rate limited|failed/.test(document.querySelector(".ask-status")?.textContent ?? ""), null, { timeout: 20000 });
    realDetail = (await page.locator(".ask-status").textContent()) ?? "";
    realOk = /rejected/.test(realDetail);
  } catch (e) {
    realDetail = String(e).slice(0, 120);
  }
  check("Ask: real api.anthropic.com is reachable from the browser (CORS ok; a bogus key is rejected)", realOk, realDetail);
  await page.screenshot({ path: join(evidence, "ask-real-endpoint-bogus-key.png") });

  // The 401 from the deliberate bogus-key request is expected; anything else is a real problem.
  const unexpected = errors.filter((e) => !/status of 401/.test(e));
  check("no console errors or warnings on desktop (expected 401 of the bogus-key check excluded)", unexpected.length === 0, unexpected.slice(0, 3).join(" | "));
  await ctx.close();

  // ---------- phone: touch orbit, tap-to-select, layout ----------
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const mp = await mctx.newPage();
  const merrors = [];
  watch(mp, merrors);
  await mp.goto(base);
  await mp.waitForFunction(() => document.querySelectorAll(".thumb[data-ready]").length === 6, null, { timeout: 30000 });
  await mp.waitForTimeout(600);
  await mp.screenshot({ path: join(evidence, "landing-phone.png") });
  await mp.screenshot({ path: join(evidence, "landing-phone-full.png"), fullPage: true });
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("phone: landing has no horizontal scroll", overflow <= 1, `overflow ${overflow}px`);

  await mp.goto(`${base}#/s/hydro-dam/4`);
  await mp.reload();
  await mp.waitForSelector(".viewer-canvas");
  await mp.waitForTimeout(1800);
  await mp.screenshot({ path: join(evidence, "explorer-phone.png") });
  await mp.screenshot({ path: join(evidence, "explorer-phone-full.png"), fullPage: true });
  const overflow2 = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("phone: explorer has no horizontal scroll", overflow2 <= 1, `overflow ${overflow2}px`);

  const cdp = await mctx.newCDPSession(mp);
  const touch = async (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  const c0 = (await mp.evaluate(() => window.__lab.debug())).camera;
  await touch("touchStart", 120, 250);
  for (let i = 1; i <= 8; i++) await touch("touchMove", 120 + i * 20, 250);
  await touch("touchEnd");
  await mp.waitForTimeout(600);
  const c1 = (await mp.evaluate(() => window.__lab.debug())).camera;
  check("phone: one-finger touch drag orbits the camera", Math.hypot(c1[0] - c0[0], c1[2] - c0[2]) > 0.05, `${c0} -> ${c1}`);
  await mp.getByRole("button", { name: "Reset view" }).click();
  await mp.waitForTimeout(1200);
  const gen = await mp.evaluate(() => window.__lab.screenOf("generator"));
  await touch("touchStart", gen.x, gen.y);
  await touch("touchEnd");
  await mp.waitForTimeout(500);
  const md = await mp.evaluate(() => window.__lab.debug());
  check("phone: tap on a part selects it and shows the card", md.selected === "generator" && (await mp.locator(".part-card").isVisible()), `selected=${md.selected}`);
  await mp.screenshot({ path: join(evidence, "part-card-phone.png") });
  check("no console errors or warnings on phone", merrors.length === 0, merrors.slice(0, 3).join(" | "));
  await mctx.close();
} catch (e) {
  check("script ran to the end without throwing", false, String(e.stack ?? e).slice(0, 400));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(evidence, "verify-report.json"), JSON.stringify({ when: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2));
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  process.exit(failed.length ? 1 : 0);
}
