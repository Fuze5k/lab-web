// End-to-end check in a real (headless) Chrome against the built site in dist/.
// Usage: npm run build && npm run verify [-- --part pages|framing|machines|ask|phone]
// Without --part everything runs (about ten minutes). Writes screenshots to evidence/v2/verify/ (not in git) and
// evidence/verify-report.json; a run of one part replaces only that part of the report.
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const evidence = join(root, "evidence", "v2", "verify");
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
const root0 = `http://127.0.0.1:${server.address().port}/`;
// Full quality: the checks must not depend on how busy this machine is.
const base = `${root0}?quality=full`;
const PARTS = ["pages", "framing", "machines", "ask", "phone"];
const asked = process.argv.includes("--part") ? process.argv[process.argv.indexOf("--part") + 1].split(",") : PARTS;
if (asked.some((p) => !PARTS.includes(p))) throw new Error(`parts: ${PARTS.join(", ")}`);
let part = "pages";

const results = [];
const problems = [];
function check(name, ok, detail = "") {
  results.push({ part, name, ok: !!ok, detail });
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

/** Test visits must not reach the visit counter. */
const uncounted = (ctx) => ctx.route(/cloudflareinsights\.com/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: "" }));
const dbg = (page) => page.evaluate(() => ({ ...window.__lab.debug(), free: window.__lab.free() }));
/** The gallery draws its pictures when it comes near the screen: go there, wait, come back. */
async function drawGallery(page) {
  await page.evaluate(() => document.querySelector("#gallery").scrollIntoView({ behavior: "instant" }));
  await page.waitForFunction(() => document.querySelectorAll(".thumb[data-ready]").length === 6, null, { timeout: 30000 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
}
const settle = (page, ms = 1500) => page.waitForTimeout(ms);
/** Address of a step; 0 is the whole thing at work, before the steps. */
const link = (id, step) => `${base}#/s/${id}${step ? `/${step}` : ""}`;
/** Open a scene from scratch and wait for its first picture. */
async function openScene(page, id, step, ms = 700) {
  await page.goto("about:blank");
  await page.goto(link(id, step));
  await page.waitForFunction(() => window.__lab && document.querySelector(".stage-wait")?.hidden, null, { timeout: 30000 });
  await settle(page, ms);
}
const least = ({ free, insets }) => Math.min(free.left, free.right, free.top - insets.top, free.bottom - insets.bottom);
async function drag(page, dx, dy, x = 200, y = 300) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}

try {
  // ---------- desktop ----------
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, permissions: ["clipboard-read", "clipboard-write"] });
  await uncounted(ctx);
  const page = await ctx.newPage();
  const errors = [];
  watch(page, errors);

  let d;
  if (asked.includes("pages")) {
  await page.goto(base);
  await drawGallery(page);
  await settle(page, 800);
  const thumbs = await page.locator(".thumb[data-ready]").count();
  check("landing: six gallery thumbnails rendered from the real scenes", thumbs === 6, `${thumbs}/6`);
  const heroShot = await page.locator(".hero-stage").screenshot();
  const rich = await pixelRichness(page, heroShot);
  check("landing: hero 3D canvas is not blank", rich > 60, `${rich} distinct colours`);
  await page.screenshot({ path: join(evidence, "landing-desktop.png") });
  await page.screenshot({ path: join(evidence, "landing-desktop-full.png"), fullPage: true });
  const hero = [];
  for (let i = 0; i < 3; i++) {
    hero.push((await page.locator(".hero-stage").screenshot()).toString("base64"));
    await page.waitForTimeout(500);
  }
  const heroCaption = await page.locator(".hero-caption .cap-title").textContent();
  check("landing: the whole engine runs", new Set(hero).size === 3 && heroCaption === "The whole engine, running", heroCaption);
  const thumbUrl = await page.locator(".thumb[data-ready]").first().evaluate((el) => getComputedStyle(el).backgroundImage.slice(0, 40));
  check("landing: thumbnails are images", thumbUrl.startsWith("url("), thumbUrl);

  const words = await page.evaluate(() => document.body.innerText);
  check("landing: no claim of expert checking; says texts are simplified and what was compared with what", !/hand-checked|by hand against|standard references/i.test(words) && /Simplified for general readers, with sources/.test(words) && /says what was not looked up/.test(words));
  await page.goto(`${base}#/checked`);
  await settle(page, 900);
  check("landing: the link to how it was checked scrolls there", await page.locator("#checked").evaluate((el) => Math.abs(el.getBoundingClientRect().top) < 200));
  await page.goto(`${base}#/`);
  await settle(page, 400);

  // gallery link opens the right scene, all at work
  await page.locator(".gcard").nth(2).click();
  await settle(page);
  d = await dbg(page);
  check("gallery card opens its scene with everything at work", d.scene === "pin-tumbler-lock" && d.step === -1 && d.machine.playing && page.url().endsWith("#/s/pin-tumbler-lock"), `${d.scene} step ${d.step} ${page.url().split("#")[1]}`);

  // ---------- every scene, every step ----------
  for (const [id, n] of Object.entries(SCENES)) {
    for (let s = 0; s <= n; s++) {
      await openScene(page, id, s, 900);
      d = await dbg(page);
      const shot = await page.locator(".stage").screenshot({ path: join(evidence, `${id}-step${s}.png`) });
      const richStage = await pixelRichness(page, shot);
      const title = await page.locator(".step-title").textContent();
      const countText = await page.locator(".step-count").textContent();
      const ok = d.scene === id && d.step === s - 1 && richStage > 80 && countText === (s ? `Step ${s} of ${n}` : "") && (s > 0 || d.faded.every((x) => d.hidden.includes(x))) && !!title;
      check(`scene ${id} step ${s}/${n} renders (URL -> scene+step, canvas has content)`, ok, `title="${title}", ${richStage} colours, highlighted=${d.highlighted.length}, flows=${d.activeFlows.join("+") || "-"}`);
    }
  }

  // ---------- dimming and highlight on a known step ----------
  await openScene(page, "heat-pump", 2, 1200);
  d = await dbg(page);
  check("step highlights the named parts and dims the others", d.highlighted.sort().join() === "compressor,hotpipe" && !d.faded.includes("compressor") && !d.faded.includes("hotpipe") && ["valve", "fan", "house", "coldpipe"].every((p) => d.faded.includes(p)), `faded: ${d.faded.join(", ")}`);

  for (const [id, first, extra] of [["greenhouse-effect", 3, "gas7"], ["neural-network", 1, "loss"]]) {
    await openScene(page, id, first);
    const early = (await dbg(page)).hidden;
    await openScene(page, id, 5);
    const late = (await dbg(page)).hidden;
    check(`${id}: a part that comes later is not there before its step`, early.includes(extra) && late.length === 0, `step ${first}: ${early.join(", ")} hidden; step 5: ${late.length} hidden`);
  }
  }

  // ---------- framing: every step, whole and clear of the buttons, at every window size ----------
  if (asked.includes("framing")) {
  part = "framing";
  const SIZES = [[1440, 900], [1920, 1080], [2560, 1080], [1366, 768], [1024, 768], [768, 1024], [844, 390], [430, 932], [390, 844], [360, 640], [320, 568]];
  for (const [id, n] of Object.entries(SCENES)) {
    let worst = Infinity;
    let at = "";
    const bad = [];
    await openScene(page, id, 1);
    for (const [w, hgt] of SIZES) {
      await page.setViewportSize({ width: w, height: hgt });
      for (let step = 0; step <= n; step++) {
        await page.goto(link(id, step));
        await settle(page, 230);
        const seen = await dbg(page);
        const room = least(seen);
        if (room < worst) [worst, at] = [room, `${w}x${hgt} step ${step}`];
        if (room < 6 || seen.step !== step - 1) bad.push(`${w}x${hgt} step ${step}: ${JSON.stringify(seen.free)}`);
      }
    }
    check(`framing: ${id} is whole at ${SIZES.length} window sizes, every step`, bad.length === 0, bad.length ? bad.join(" | ") : `least room ${worst}px at ${at}`);
  }
  for (const [w, hgt] of [[1360, 860], [390, 844]]) {
    await page.setViewportSize({ width: w, height: hgt });
    for (const id of Object.keys(SCENES)) {
      await openScene(page, id, 1, 300);
      const seen = [];
      for (const [dx, dy] of [[160, 0], [160, 40], [160, -80], [160, 130], [160, -40]]) {
        await drag(page, dx, dy, 110, 260);
        await settle(page, 500);
        seen.push(least(await dbg(page)));
      }
      check(`framing: ${id} stays whole while it is turned all the way round, ${w}x${hgt}`, Math.min(...seen) > 0, `least room ${Math.min(...seen)}px`);
    }
  }
  await page.setViewportSize({ width: 1360, height: 860 });
  // Cut-open bodies must not hide the inside when a model is turned round.
  for (const [id, step, body] of [["four-stroke-engine", 3, "block"], ["pin-tumbler-lock", 3, "housing"], ["heat-pump", 3, "house"], ["hydro-dam", 4, "powerhouse"]]) {
    await openScene(page, id, step);
    const before = (await dbg(page)).glass;
    await drag(page, 430, 30);
    await settle(page, 900);
    const { glass, camera } = await dbg(page);
    check(`${id}: seen from behind, the body turns to glass and shows the inside`, before.length === 0 && glass.includes(body) && camera[2] < 0, `front: ${before.length} glass; behind: ${glass.join(", ")}`);
    await page.locator(".stage").screenshot({ path: join(evidence, `${id}-behind.png`) });
  }
  }

  if (asked.includes("machines")) {
  part = "machines";
  // ---------- engine: linked in the running page, not only in the maths ----------
  await openScene(page, "four-stroke-engine", 5);
  const seenAngles = [];
  let linkError = 0;
  for (let i = 0; i < 12; i++) {
    const { positions: p, machine } = await dbg(page);
    // The rod's origin is halfway between its two eyes, so the crank pin is the piston pin mirrored in it.
    const pin = [2 * p.rod[0] - p.piston[0], 2 * p.rod[1] - p.piston[1]];
    linkError = Math.max(linkError, Math.abs(Math.hypot(pin[0] - p.crank[0], pin[1] - p.crank[1]) - 0.11), Math.abs(Math.hypot(pin[0] - p.piston[0], pin[1] - p.piston[1]) - 0.36), Math.abs(p.piston[0]));
    seenAngles.push(Math.round(machine.at * 720));
    await page.waitForTimeout(170);
  }
  check("engine: in the running page the rod always joins piston and crank pin", linkError < 0.004 && new Set(seenAngles).size > 8, `largest error ${linkError.toFixed(4)}, crank at ${seenAngles.join(", ")}`);
  const bar = page.locator(".tl-range");
  const turnTo = async (deg) => {
    await bar.evaluate((el, v) => {
      el.value = String(v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, Math.round((deg / 720) * 1000));
    await settle(page, 250);
    return dbg(page);
  };
  const rest = (await turnTo(270)).positions;
  const intake = await turnTo(90);
  const exhaust = await turnTo(630);
  check("engine: dragging the bar stops the motor and turns the crank by hand", intake.machine.playing === false && Math.abs(intake.machine.at * 720 - 90) < 1.5, intake.machine.status);
  check("engine: at 90 degrees only the intake valve is open, at 270 none, at 630 only the exhaust valve", intake.positions.valve_in[1] < rest.valve_in[1] - 0.03 && intake.positions.valve_ex[1] === rest.valve_ex[1] && exhaust.positions.valve_ex[1] < rest.valve_ex[1] - 0.03 && exhaust.positions.valve_in[1] === rest.valve_in[1], `${intake.machine.status} | ${exhaust.machine.status}`);
  check("engine: the spark is reported just before the top", /spark/.test((await turnTo(354)).machine.status) && !/spark/.test((await turnTo(340)).machine.status));
  await page.screenshot({ path: join(evidence, "engine-by-hand.png") });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await settle(page, 500);
  check("engine: Play starts it again", (await dbg(page)).machine.playing === true);
  check("engine: the last step is about all four strokes, so the bar does not leave it", (await dbg(page)).step === 4);
  await openScene(page, "four-stroke-engine", 1);
  const told = [];
  for (const deg of [90, 270, 450, 630, 100]) {
    await turnTo(deg);
    const { step, machine } = await dbg(page);
    told.push(`${Math.round(machine.at * 720)}: ${await page.locator(".step-title").textContent()} (step ${step + 1}, ${page.url().split("/").at(-1)})`);
  }
  check("engine: dragging the bar brings up the text of the stroke it is in, and the crank stays there", /^90: Intake.*step 1, 1/.test(told[0]) && /^270: Compression.*step 2, 2/.test(told[1]) && /^450: Power.*step 3, 3/.test(told[2]) && /^630: Exhaust.*step 4, 4/.test(told[3]) && /^100: Intake/.test(told[4]), told.join(" | "));
  await openScene(page, "four-stroke-engine", 2, 100);
  const shown = [];
  for (let i = 0; i < 70; i++) {
    shown.push((await dbg(page)).machine.at * 720);
    await page.waitForTimeout(110);
  }
  check("engine: a step repeats its own stroke and never runs through the others", Math.min(...shown) >= 179.9 && Math.max(...shown) <= 345.1 && shown.some((v, i) => i && v < shown[i - 1] - 100), `crank between ${Math.round(Math.min(...shown))} and ${Math.round(Math.max(...shown))} for ${Math.round((shown.length * 110) / 1000)} s and more`);
  await openScene(page, "four-stroke-engine", 1);
  await page.keyboard.press("ArrowRight");
  await settle(page, 400);
  const mid = (await dbg(page)).machine;
  check("engine: Next runs on into the next stroke without a jump", mid.at * 720 > 60 && mid.at * 720 < 330, `crank at ${Math.round(mid.at * 720)}`);

  // ---------- lock: blocked until the key is in ----------
  await openScene(page, "pin-tumbler-lock", 1);
  const blocked = await dbg(page);
  await bar.evaluate((el) => { el.value = "1000"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await settle(page, 250);
  const open = await dbg(page);
  check("lock: 0 of 5 splits on the line without the key, 5 of 5 and turned with it", /^0 of 5.*blocked/.test(blocked.machine.status) && /All 5.*turned 60/.test(open.machine.status) && open.step === 3, `${blocked.machine.status} | ${open.machine.status}`);
  check("lock: the key pins turn with the plug, the driver pins stay in the housing", open.positions.keypin1[2] > 0.05 && [1, 2, 3, 4, 5].every((i) => open.positions[`driver${i}`][2] === 0 && Math.abs(open.positions[`driver${i}`][1] - 0.585) < 0.002));

  await openScene(page, "pin-tumbler-lock", 1);
  await page.getByRole("button", { name: "Play the next step" }).click();
  await settle(page, 900);
  const slid = await dbg(page);
  check("lock: in step 1 nothing moves, so the play button goes to step 2 and the key slides in", slid.step === 1 && slid.machine.playing && slid.machine.at > 0.01, `step ${slid.step + 1}, bar at ${slid.machine.at}`);

  // ---------- moves accumulate forward and reset when going back ----------
  await openScene(page, "pin-tumbler-lock", 1);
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
  await page.getByRole("button", { name: "Next: Hydro dam" }).click();
  await settle(page, 1200);
  d = await dbg(page);
  check("the last step leads on to the next explainer", d.scene === "hydro-dam" && d.step === -1 && page.url().endsWith("#/s/hydro-dam"), `${d.scene} step ${d.step + 1}`);
  await openScene(page, "neural-network", 5);
  await page.getByRole("button", { name: "Next: Heat pump" }).click();
  await settle(page, 900);
  check("after the last explainer comes the first", (await dbg(page)).scene === "heat-pump");

  // ---------- clamping and bad routes ----------
  await openScene(page, "hydro-dam", 99);
  check("step beyond the end clamps to the last step", (await dbg(page)).step === 4);
  await page.goto(`${base}#/s/no-such-thing/1`);
  await page.reload();
  await settle(page, 400);
  check("unknown scene shows a clear not-found page", (await page.locator(".notfound h1").textContent())?.includes("not here"));
  await page.screenshot({ path: join(evidence, "not-found.png") });

  // ---------- orbit and click-to-select with the mouse ----------
  await openScene(page, "four-stroke-engine", 3, 1200);
  const cam0 = (await dbg(page)).camera;
  await page.mouse.move(400, 450);
  await page.mouse.down();
  await page.mouse.move(520, 430, { steps: 8 });
  await page.mouse.up();
  await settle(page, 600);
  const cam1 = (await dbg(page)).camera;
  check("mouse drag orbits the camera", Math.hypot(cam1[0] - cam0[0], cam1[2] - cam0[2]) > 0.05, `${cam0} -> ${cam1}`);
  const resetShown = await page.locator(".reset").isVisible();
  await page.getByRole("button", { name: "Reset view" }).click();
  await settle(page, 1200);
  check("the reset button shows only while the view is moved", resetShown && !(await page.locator(".reset").isVisible()), `after a drag ${resetShown}`);
  const cam2 = (await dbg(page)).camera;
  check("reset view returns the camera", Math.hypot(cam2[0] - cam0[0], cam2[1] - cam0[1], cam2[2] - cam0[2]) < 0.05, `${cam2}`);
  const wheelBefore = (await dbg(page)).camera;
  await page.mouse.move(400, 450);
  await page.mouse.wheel(0, -600);
  await settle(page, 800);
  const wheelAfter = (await dbg(page)).camera;
  const zoomedRoom = Object.values((await dbg(page)).free);
  await page.mouse.wheel(0, -1500);
  await settle(page, 500);
  check("the framing ruler works: zoomed right in, it reports the model as cut off", Math.min(...Object.values((await dbg(page)).free)) < 0, `${zoomedRoom} -> ${Object.values((await dbg(page)).free)}`);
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
  check("scene switcher loads another scene, all at work", d.scene === "greenhouse-effect" && d.step === -1 && page.url().endsWith("#/s/greenhouse-effect"), `${d.scene}`);

  // ---------- browser back goes to the previous scene ----------
  await page.goBack();
  await settle(page, 1500);
  check("browser back returns to the previous scene", (await dbg(page)).scene === "four-stroke-engine", `${(await dbg(page)).scene}`);

  }

  if (asked.includes("ask")) {
  part = "ask";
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
  await page.waitForFunction(() => location.hash === "#/custom", null, { timeout: 15000 });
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

  }
  // The 401 from the deliberate bogus-key request is expected; anything else is a real problem.
  const unexpected = errors.filter((e) => !/status of 401/.test(e));
  if (asked.some((p) => p !== "phone")) check(`no console errors or warnings on desktop (${asked.filter((p) => p !== "phone").join(", ")}; the expected 401 of the bogus-key check left out)`, unexpected.length === 0, unexpected.slice(0, 3).join(" | "));
  await ctx.close();

  if (asked.includes("phone")) {
  part = "phone";
  // ---------- phone: touch orbit, tap-to-select, layout ----------
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await uncounted(mctx);
  const mp = await mctx.newPage();
  const merrors = [];
  watch(mp, merrors);
  await mp.goto(base);
  await drawGallery(mp);
  await mp.waitForTimeout(600);
  await mp.screenshot({ path: join(evidence, "landing-phone.png") });
  await mp.screenshot({ path: join(evidence, "landing-phone-full.png"), fullPage: true });
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("phone: landing has no horizontal scroll", overflow <= 1, `overflow ${overflow}px`);

  await openScene(mp, "four-stroke-engine", 3, 1000);
  const first = await mp.evaluate(() => [".step-title", ".step-text", ".step-nav", ".tl-range"].map((s) => document.querySelector(s).getBoundingClientRect().bottom <= window.innerHeight + 1));
  check("phone: model, bar, step text and Back/Next are all on the first screen", first.every(Boolean), first.join(","));
  check("phone: no button covers the model before it is turned", !(await mp.locator(".reset").isVisible()));
  check("phone: a hint says what to do", (await mp.locator(".stage-hint").innerText()) === "Drag to turn · tap a part");
  await mp.screenshot({ path: join(evidence, "engine-phone.png") });

  for (const [w, hgt] of [[430, 932], [390, 844], [360, 740]]) {
    await mp.setViewportSize({ width: w, height: hgt });
    const covered = [];
    const jumps = [];
    let high = Infinity;
    for (const [id, n] of Object.entries(SCENES)) {
      await openScene(mp, id, 1, 200);
      const tops = new Set();
      for (let step = 0; step <= n; step++) {
        await mp.goto(link(id, step));
        await mp.waitForTimeout(120);
        const at = await mp.evaluate(() => {
          const box = (s) => document.querySelector(s).getBoundingClientRect();
          const last = [...document.querySelectorAll(".panel > .step-block .step-text, .panel > .step-block .flow-chip")].at(-1);
          return { words: last.getBoundingClientRect().bottom, nav: box(".step-nav").top, end: box(".step-nav").bottom, wide: [...document.querySelectorAll(".step-nav .btn")].at(-1).getBoundingClientRect().right, stage: box(".stage").height, window: innerHeight, across: innerWidth };
        });
        tops.add(Math.round(at.nav));
        high = Math.min(high, Math.round(at.stage));
        if (at.words > at.nav + 1 || at.end > at.window + 1 || at.wide > at.across) covered.push(`${id} ${step}`);
      }
      if (tops.size > 1) jumps.push(id);
    }
    check(`phone ${w}x${hgt}: in every step the whole text, every chip and Back/Next are on the first screen, none covered`, covered.length === 0, covered.join(", ") || `the model gets at least ${high}px`);
    check(`phone ${w}x${hgt}: Back and Next keep their place from step to step`, jumps.length === 0, jumps.join(", "));
  }
  await mp.setViewportSize({ width: 390, height: 844 });
  await openScene(mp, "hydro-dam", 4, 1200);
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
  const cardAt = await mp.evaluate(() => [".part-card", ".stage", ".step-nav"].map((s) => document.querySelector(s).getBoundingClientRect()).map((r) => [r.top, r.bottom]));
  check("phone: the card stands below the model, in place of the step's text, above Back/Next", cardAt[0][0] >= cardAt[1][1] - 1 && cardAt[0][1] <= cardAt[2][0] + 1 && !(await mp.locator(".panel > .step-block .step-text").isVisible()), `model ends at ${Math.round(cardAt[1][1])}, card ${Math.round(cardAt[0][0])} to ${Math.round(cardAt[0][1])}`);
  check("phone: the hint is gone after the first touch", await mp.locator(".stage-hint").evaluate((e) => e.classList.contains("read")));
  await mp.screenshot({ path: join(evidence, "part-card-phone.png") });
  await mp.getByRole("button", { name: "Next →" }).click();
  await mp.waitForTimeout(500);
  check("phone: the next step closes the card and shows its text", (await mp.locator(".part-card").isHidden()) && (await mp.locator(".panel > .step-block .step-text").first().isVisible()));
  check("no console errors or warnings on phone", merrors.length === 0, merrors.slice(0, 3).join(" | "));
  await mctx.close();
  }
} catch (e) {
  check("script ran to the end without throwing", false, String(e.stack ?? e).slice(0, 400));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  const file = join(root, "evidence", "verify-report.json");
  const before = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).results.filter((r) => r.part && !asked.includes(r.part)) : [];
  const all = [...before, ...results].sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part));
  const bad = all.filter((r) => !r.ok).length;
  writeFileSync(file, JSON.stringify({ when: new Date().toISOString(), passed: all.length - bad, failed: bad, results: all }, null, 2));
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  process.exit(failed.length ? 1 : 0);
}
