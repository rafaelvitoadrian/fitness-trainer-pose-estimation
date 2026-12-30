import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 840 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const v = (window.clip = document.createElement("video"));
      v.src = "/sample.mp4";
      v.muted = true;
      v.loop = true;
      await v.play();
      return v.captureStream();
    };
    const start = AudioBufferSourceNode.prototype.start;
    window.alertCount = 0;
    AudioBufferSourceNode.prototype.start = function (...a) {
      window.alertCount++;
      return start.apply(this, a);
    };
  });
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.goto(process.env.URL);
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await p.context().setOffline(true);
  await p.reload();
  await click("Mulai kamera");
  for (const [name, val] of [
    ["Set", "2"],
    ["Repetisi per set", "1"],
  ]) {
    const input = p.getByRole("spinbutton", { name, exact: true });
    await input.fill(val);
    await input.blur();
  }
  await p.getByLabel("Istirahat antarset").selectOption("15");
  await click("Mulai latihan");
  await click("Setuju dan lanjut");
  await p.locator(".rest-clock").waitFor({ timeout: 45000 });
  const current = await p.locator(".live").innerText();
  assert.match(current, /1 \/ 2 rep/);
  await p.waitForTimeout(3000);
  assert.match(await p.locator(".live").innerText(), /1 \/ 2 rep/);
  await p.waitForFunction(() => window.alertCount === 1, null, {
    timeout: 22000,
  });
  await p.locator(".live").waitFor({ state: "hidden", timeout: 25000 });
  await click("Riwayat");
  const entry = p.locator(".item").first();
  await entry.waitFor();
  assert.match(await entry.innerText(), /Bicep Curl · 2 rep/);
  assert.deepEqual(errors, []);
  console.log("Rest timer, sound and stored replay OK");
} finally {
  await browser.close();
}
