// Exercise the actual MediaPipe and Go live pipeline with a moving camera feed.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  p.on("pageerror", (error) => errors.push(error.message));
  await p.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const clip = document.createElement("video");
      clip.muted = true;
      clip.playsInline = true;
      clip.src = "/sample.mp4";
      window.testSource = clip;
      await clip.play();
      return clip.captureStream();
    };
  });
  await p.goto(process.env.URL || "http://127.0.0.1:8080");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("Mulai kamera");
  const variant = process.env.MODEL || "lite";
  await p.locator("input[name=model][value=" + variant + "]").check();
  await p.waitForTimeout(220);
  await p.screenshot({ path: "/tmp/formlab-" + variant + ".png" });
  await click("Mulai latihan");
  await p.locator(".live").waitFor({ timeout: 30000 });
  await p.waitForFunction(
    () => /[1-9] \/ 10 rep/.test(document.querySelector(".live")?.textContent),
    null,
    { timeout: 25000 },
  );
  await click("Selesai");
  await p.getByText("Video lokal", { exact: true }).waitFor();
  await click("Riwayat");
  const row = p.locator(".item").first();
  await row.waitFor();
  const result = await row.innerText();
  assert.match(result, /Bicep Curl · [1-9]\d* rep · [A-F]/);
  assert.deepEqual(errors, []);
  console.log("Live", result);
} finally {
  await browser.close();
}
