// Migration, encrypted portability and opt-in diagnostics, all offline.
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { readLocal } from "./vault-test-helper.mjs";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const errors = [];
const origin = process.env.URL;
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).first();
const pass = (p) => p.getByLabel(/Kata sandi/).fill("uji-lintas-perangkat");
const upload = (p, buffer) =>
  p.locator("dialog input[type=file]").setInputFiles({
    name: "uji.flb",
    mimeType: "application/octet-stream",
    buffer,
  });
async function prepare() {
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    acceptDownloads: true,
  });
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(origin);
  await p.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
    null,
    { timeout: 60000 },
  );
  await p.context().setOffline(true);
  return p;
}
try {
  const p = await prepare();
  const sample = JSON.parse(
    readFileSync(new URL("./src/sample.json", import.meta.url)),
  );
  await p.locator(".strip button").first().click();
  await p.getByText("Bandingkan sisi tubuh").click();
  assert.equal(await p.locator(".joint-pairs tbody tr").count(), 4);
  assert.ok(
    await p
      .locator(".joint-pairs")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await p
    .locator(".joint-pairs")
    .screenshot({ path: "/tmp/formlab-joints.png" });
  await p.evaluate(
    (frames) =>
      new Promise((resolve, reject) => {
        localStorage.setItem(
          "formlab-body-v1",
          JSON.stringify({ "2026-02-18": { kg: 73.5 } }),
        );
        localStorage.setItem("name", "Uji Lokal");
        const r = indexedDB.open("formlab-v1", 2);
        r.onsuccess = () => {
          const tx = r.result.transaction(["sessions", "history"], "readwrite");
          const id = "1-9-7-5";
          const row = {
            id,
            exercise: "bicep_curl",
            date: 100,
            updated: 101,
            model: "full",
          };
          tx.objectStore("sessions").put(
            {
              ...row,
              width: 920,
              ratio: 920 / 556,
              duration: 39.52,
              frames,
              marks: Array.from({ length: 34 }, (_, t) => ({
                x: 0.3,
                y: 0.4,
                t,
              })),
              name: "private.mp4",
            },
            id,
          );
          tx.objectStore("history").put(row, id);
          tx.oncomplete = () => {
            r.result.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
    sample,
  );
  await p.reload();
  await button(p, "Profil").click();
  assert.equal(
    await p.evaluate(
      () =>
        localStorage.getItem("formlab-body-v1") || localStorage.getItem("name"),
    ),
    null,
  );
  assert.equal((await p.evaluate(readLocal, 1)).exercise, "bicep_curl");
  await p.getByRole("switch", { name: "Mode gelap" }).check();
  await p.getByRole("switch", { name: "Catat kegagalan aplikasi" }).check();
  await p.evaluate(() => window.dispatchEvent(new Event("error")));
  assert.equal(await p.evaluate(() => localStorage.failures), "1");
  await p.getByRole("switch", { name: "Catat kegagalan aplikasi" }).uncheck();
  assert.equal(await p.evaluate(() => localStorage.getItem("failures")), null);
  await pass(p);
  const promise = p.waitForEvent("download");
  await button(p, "Buat cadangan").click();
  const archive = readFileSync(await (await promise).path());
  assert.equal(archive.subarray(0, 4).toString(), "FLB1");
  assert.ok(!archive.includes("bicep_curl"));
  await p.reload();
  await button(p, "Profil").click();
  assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
  assert.ok(
    await p
      .locator("dialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await p.screenshot({ path: "/tmp/formlab-dark.png" });
  const other = await prepare();
  await button(other, "Profil").click();
  await other.getByLabel(/Kata sandi/).fill("password-salah");
  await upload(other, archive);
  await other.getByText(/Periksa kata sandi/).waitFor();
  assert.equal(await other.evaluate(readLocal, 1), null);
  await pass(other);
  const restore = async (bytes) => {
    const loaded = other.waitForEvent("load");
    await upload(other, bytes);
    await loaded;
    await button(other, "Profil").waitFor();
  };
  await restore(archive);
  assert.equal((await other.evaluate(readLocal, 1)).marks.length, 34);
  assert.equal(
    (await other.evaluate(readLocal, 1)).frames.length,
    sample.length,
  );
  assert.equal(
    (await other.evaluate(readLocal, "formlab-body-v1"))["2026-02-18"].kg,
    73.5,
  );
  await button(other, "Profil").click();
  await pass(other);
  await restore(
    readFileSync(
      new URL(
        "../android/app/src/androidTest/assets/web-backup.flb",
        import.meta.url,
      ),
    ),
  );
  assert.equal((await other.evaluate(readLocal, "formlab-plan-v1")).focus, 2);
  await button(other, "Riwayat").click();
  await other
    .getByText(/Bicep Curl · 19 rep · A/)
    .first()
    .waitFor();
  await other
    .getByText(/Bicep Curl · 19 rep · A/)
    .first()
    .click();
  const panel = other.locator(".personal-range");
  await other.locator(".strip button").first().click();
  await panel.locator("summary").click();
  await panel.locator("input").first().fill("32");
  assert.ok(await button(panel, "Simpan acuan").isDisabled());
  await panel.locator("input").last().fill("40");
  await button(panel, "Simpan acuan").click();
  await panel.getByText(/Kecocokan 100%/).waitFor();
  await panel.screenshot({ path: "/tmp/formlab-reference.png" });
  assert.equal(
    Object.values(await other.evaluate(readLocal, "formlab-range-v1"))[0].Ratio,
    0.8,
  );
  await button(panel, "Nonaktifkan").click();
  await button(panel, "Aktifkan").waitFor();
  assert.equal(await panel.getByText(/Kecocokan/).count(), 0);
  await other.reload();
  await button(other, "Profil").click();
  await other.getByText("Kelola acuan pribadi").click();
  await button(other, "Aktifkan").click();
  await button(other, "Nonaktifkan").waitFor();
  await button(other, "Hapus acuan").click();
  await other.getByText("Acuan dihapus.").waitFor();
  assert.equal(await other.evaluate(readLocal, "formlab-range-v1"), null);
  await button(other, "Tutup").click();
  const legacy = (n) =>
    readFileSync(
      new URL(
        "../android/app/src/androidTest/assets/markers-" + n + ".flb",
        import.meta.url,
      ),
    );
  let count = 1;
  for (const n of [4, 5, 34, 34, 35]) {
    await button(other, "Profil").click();
    await pass(other);
    if (n === 35) {
      await upload(other, legacy(n));
      await other.getByText(/Periksa kata sandi/).waitFor();
    } else {
      await restore(legacy(n));
      count = Math.min(4, count + 1);
    }
    assert.equal(
      (await other.evaluate(readLocal, count)).marks.length,
      Math.min(n, 34),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "OK: legacy migration, offline encrypted session + body + program restore, wrong password, privacy, dark mode",
  );
} finally {
  await browser.close();
}
