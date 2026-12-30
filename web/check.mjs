import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--enable-unsafe-swiftshader",
  ],
});
const p = await b.newPage({
  viewport: { width: 1366, height: 980 },
  acceptDownloads: true,
});
p.setDefaultTimeout(8000);
let errors = [];
p.on("pageerror", (e) => {
  errors.push(String(e));
  console.error(e.message);
});
p.on("console", (m) => {
  if (m.type() === "error") console.log("console", m.text().slice(0, 170));
});
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
try {
  await p.goto(process.env.URL || "http://127.0.0.1:8282/");
  await p.waitForTimeout(1400);
  console.log((await p.locator("body").innerText()).slice(0, 380));
  await p.screenshot({ path: "/tmp/studio.png", fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(300);
  await p.screenshot({ path: "/tmp/hp.png", fullPage: true });
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
  await click("Putar");
  await p.waitForTimeout(500);
  await click("Jeda");
  await click("Simpan sesi");
  await p.waitForTimeout(500);
  await click("Riwayat");
  await p.getByText("Bicep Curl · 19 rep", { exact: false }).first().click();
  await click("Lihat laporan");
  await p
    .locator("dialog")
    .getByText(/Sangat baik/)
    .first()
    .waitFor();
  await click("Tutup");
  await click("Panduan");
  await p.waitForTimeout(1800);
  const pose = p.locator(".space svg");
  const before = await pose.innerHTML();
  assert.ok((await pose.locator("circle").count()) > 0);
  await p.getByLabel("Rotasi 3D").press("ArrowRight");
  assert.notEqual(await pose.innerHTML(), before);
  await p.screenshot({ path: "/tmp/guide.png" });
  await click("Tutup");
  await click("Mulai kamera");
  await click("Mulai latihan");
  await click("Batal");
  assert.equal(await p.locator(".live").count(), 0);
  await click("Mulai latihan");
  await click("Setuju dan lanjut");
  await p.locator(".live").waitFor({ timeout: 30000 });
  await p.waitForFunction(() => {
    const v = document.querySelector(".film video");
    return v?.srcObject?.active && !v.paused && v.currentTime > 1;
  });
  await p.screenshot({ path: "/tmp/cam.png" });
  await click("Selesai");
  await p.waitForTimeout(1200);
  console.log("live", (await p.locator("body").innerText()).slice(0, 150));
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
