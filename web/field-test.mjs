import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  page.setDefaultTimeout(7000);
  await page.context().setOffline(true);
  await page.setContent(
    await readFile(
      new URL("../release/play/field.html", import.meta.url),
      "utf8",
    ),
  );
  const byId = (id) => page.locator("#" + id);
  async function save() {
    const file = page.waitForEvent("download");
    await byId("save").click();
    return JSON.parse(await readFile(await (await file).path(), "utf8"));
  }
  const phone = byId("device");
  for (const [name, value] of Object.entries({
    device: "Uji sintetis",
    android: "15",
    seconds: "180",
    manual: "10",
    observed: "9",
    startBattery: "90",
    endBattery: "88",
  }))
    await phone.locator("[name=" + name + "]").fill(value);
  await phone.locator(".primary").click();
  const result = await save();
  assert.equal(result.tests[0].observed, 9);
  assert.equal(result.tests[0].fps, null);
  assert.equal(result.tests[0].camera, "Belum diuji");
  await byId("tabCoach").click();
  await byId("labelForm").locator("[name=coach]").fill("P01");
  async function load(file) {
    await byId("labelForm").locator("[name=consent]").check();
    await byId("file").setInputFiles(
      fileURLToPath(new URL("./public/" + file, import.meta.url)),
    );
    await page.waitForFunction(
      () => document.querySelector("video").readyState >= 1,
    );
  }
  async function mark(t) {
    await byId("clip").evaluate((el, t) => (el.currentTime = t), t);
    await byId("mark").click();
  }
  await load("sample.mp4");
  await mark(1.5);
  await mark(1.5);
  await byId("score").fill("75");
  await byId("labelForm").locator(".primary").click();
  assert.equal(await byId("exercise").locator("option").count(), 18);
  await byId("exercise").selectOption("plank");
  await load("panduan.mp4");
  await mark(0.25);
  await mark(3.5);
  await byId("score").fill("85");
  await byId("labelForm").locator(".primary").click();
  const rows = await save();
  assert.deepEqual(
    rows.map((r) => r.ends),
    [
      [1.5, 1.5],
      [1.25, 2.25, 3.25],
    ],
  );
  assert.equal(rows[0].video, "sample.mp4");
  assert.equal(rows[1].exercise, "plank");
  for (const w of [320, 390, 1280]) {
    await page.setViewportSize({ width: w, height: 820 });
    for (const tab of ["tabPhone", "tabCoach"]) {
      await byId(tab).click();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        w,
      );
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "Offline field tool: synthetic phone log, simultaneous curls, timed plank, exports, no network and responsive layout OK",
  );
} finally {
  await browser.close();
}
