// Runs the viewer in an emulated phone (installed Chrome via playwright-core)
// and saves screenshots of a basic flow. Start `npm run dev` first.
// Usage: node scripts/phone-sim.mjs [url] [outDir]
import { chromium, devices } from "playwright-core";
import { mkdir } from "node:fs/promises";

const url = process.argv[2] ?? "http://localhost:5173/";
const out = process.argv[3] ?? "phone-sim-shots";
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ ...devices["iPhone 14"] });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));

const { width: W, height: H } = page.viewportSize();
const shot = async (name) => {
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("shot", name, "|", await page.locator("#hint").textContent());
};

await page.goto(url);
await shot("01-start");

// Tap the back wall (upper middle of the screen), then go to 2D.
await page.touchscreen.tap(W / 2, H * 0.3);
await shot("02-wall-selected");
await page.tap("#mode-btn");
await shot("03-2d");

// Pick a part from the catalog and place it on the wall.
await page.tap("#catalog-btn");
await page.fill("#search", "ventil");
await shot("04-catalog");
await page.tap("#catalog-list li");
await page.touchscreen.tap(W / 2, H * 0.4);
await shot("05-placed-2d");

// Back to 3D.
await page.tap("#mode-btn");
await shot("06-back-3d");

// Load the sample room.
await page.tap("#sample-btn");
await page.waitForFunction(() => !document.getElementById("hint").textContent.startsWith("Laddar"), null, { timeout: 120000 });
await shot("07-sample-room");
await page.tap("#align-btn");
await shot("08-align-panel");

console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "no console errors");
await browser.close();
