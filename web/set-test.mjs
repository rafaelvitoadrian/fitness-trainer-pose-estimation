import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(process.env.URL);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.context().setOffline(true);
  await page.reload();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("Lihat laporan");
  const section = page.getByRole("region", { name: "Analisis set" });
  await section.waitFor();
  const text = await section.innerText();
  assert.match(text, /Set 1 · 19 rep · 91 A/);
  assert.match(text, /Kanan · 10 rep · Skor 93/);
  assert.match(text, /Kiri · 9 rep · Skor 89/);
  assert.match(text, /Laju -9%/);
  for (const width of [320, 390, 1152]) {
    await page.setViewportSize({ width, height: 844 });
    await section.scrollIntoViewIfNeeded();
    assert.ok(
      await section.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
    if (process.env.REVIEW_SHOT && width === 390)
      await section.screenshot({ path: process.env.REVIEW_SHOT });
  }
  for (const name of ["Tinjau #6", "Acuan #2"]) {
    await click(name);
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await page
      .getByText(new RegExp("Rep " + name.split("#")[1] + " · Kiri"))
      .first()
      .waitFor();
    if (name === "Tinjau #6") await click("Lihat laporan");
  }
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    click("Unduh CSV"),
  ]);
  const stream = await dl.createReadStream();
  let csv = "";
  for await (const part of stream) csv += part;
  const rows = csv
    .trimEnd()
    .split("\n")
    .map((line) => line.split(";"));
  assert.equal(rows.length, 20);
  assert.ok(rows.every((r) => r.length === 20));
  assert.equal(rows[1][15], "1");
  assert.ok(Number(rows[1][16]) > 0 && Number(rows[1][17]) > 0);
  await click("Ukur kecepatan barbel");
  const film = page.locator(".film").first();
  const point = (x, y) => film.click({ position: { x, y } });
  // Playback can pause between slider steps. Use a known time origin
  // instead of assuming three keystrokes advance by at least 30 ms.
  const slider = page.getByLabel("Waktu video");
  await slider.press("Home");
  assert.equal(Number(await slider.inputValue()), 0);
  await point(20, 25);
  await point(120, 25);
  await point(40, 50);
  for (let j = 0; j < 10; j++) await slider.press("ArrowRight");
  assert.equal(Number(await slider.inputValue()), 0.1);
  await point(100, 85);
  await page.getByText(/2\/32 titik/).waitFor();
  for (let j = 0; j < 10; j++) await slider.press("ArrowRight");
  assert.equal(Number(await slider.inputValue()), 0.2);
  await point(140, 65);
  await page.getByText(/3\/32 titik/).waitFor();
  await click("Urungkan titik");
  await page.getByText(/2\/32 titik/).waitFor();
  await point(140, 65);
  await click("Lihat laporan");
  const report = page.locator("dialog[open]");
  await report.getByText("Urutan gerakan").waitFor();
  await report.getByText(/Segmen tercepat/).waitFor();
  if (process.env.SEQUENCE_SHOT) {
    await report.getByText("Lintasan barbel 2D").scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.SEQUENCE_SHOT });
  }
  await report.locator(".movement-list button").first().click();
  await page.locator("dialog[open]").waitFor({ state: "detached" });
  await page
    .getByRole("button", { name: "Jeda", exact: true })
    .first()
    .waitFor();
  // Replace the sample only in this disposable offline browser context.
  const videoBytes = await readFile(
    new URL("../android/app/src/androidTest/assets/bar.mp4", import.meta.url),
  );
  await page.evaluate(async (bytes) => {
    const id = (await caches.keys()).find((k) => k.startsWith("formlab-"));
    await (
      await caches.open(id)
    ).put(
      "/sample.mp4",
      new Response(new Uint8Array(bytes), {
        headers: { "Content-Type": "video/mp4" },
      }),
    );
  }, Array.from(videoBytes));
  await page.reload();
  await click("Ukur kecepatan barbel");
  await slider.press("Home");
  await point(20, 25);
  await point(120, 25);
  await click("Lacak penanda magenta");
  await page.getByText(/1[123]\/32 titik/).waitFor({ timeout: 10000 });
  await click("Urungkan titik");
  await page.getByText(/1[012]\/32 titik/).waitFor();
  assert.deepEqual(errors, []);
  console.log("Offline set report, same-side playback and CSV passed");
} finally {
  await browser.close();
}
