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
  const offline = process.env.OFFLINE === "1";
  if (offline) {
    await p.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
      null,
      { timeout: 45000 },
    );
    await p.context().setOffline(true);
    await p.reload();
    assert.equal(
      await p.evaluate(async () => {
        if (navigator.onLine) return false;
        for (const path of [
          "/pose.task",
          "/pose-full.task",
          "/pose-heavy.task",
          "/coach/start.wav",
        ]) {
          const r = await fetch(path);
          if (!r.ok || (await r.blob()).size < 1000) return false;
        }
        try {
          await fetch("/api/sessions");
          return false;
        } catch {
          return true;
        }
      }),
      true,
    );
  }
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("Mulai kamera");
  const variant = process.env.MODEL || "lite";
  await p.locator("input[name=model][value=" + variant + "]").check();
  if (offline) {
    await p.getByLabel("Suara bahasa Indonesia").check();
    await p.getByLabel("Tampilkan performa").check();
    await p.getByLabel("Tempo pelan terencana").check();
    await p.getByLabel("Saran jeda saat teknik turun").uncheck();
  }
  await p.waitForTimeout(220);
  await p.screenshot({ path: "/tmp/formlab-" + variant + ".png" });
  await click("Mulai latihan");
  await click("Setuju dan lanjut");
  await p.locator(".live").waitFor({ timeout: 30000 });
  if (process.env.BENCH === "1") await p.waitForTimeout(15000);
  await p.waitForFunction(
    () => /[1-9] \/ 10 rep/.test(document.querySelector(".live")?.textContent),
    null,
    { timeout: 25000 },
  );
  if (offline) {
    await p.waitForFunction(() =>
      /FPS/.test(document.querySelector(".live")?.textContent),
    );
    await p.screenshot({ path: "/tmp/coach14.png" });
  }
  await click("Selesai");
  await p.getByText("Video lokal", { exact: true }).waitFor();
  await p.locator(".coach-tips").waitFor({ timeout: 10000 });
  if (offline) {
    await click("Profil");
    await p.getByText("Performa kamera", { exact: true }).click();
    const bench = await p
      .locator("dialog")
      .getByText(/CPU WASM/)
      .innerText();
    assert.match(bench, /p95/);
    console.log("Benchmark", bench);
    await click("Hapus ringkasan performa");
    await click("Tutup");
  }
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
