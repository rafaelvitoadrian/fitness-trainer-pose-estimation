import { readLocal } from "./vault-test-helper.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const url = process.env.URL,
  key = process.env.FORMLAB_SYNC_KEY;
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname) && key);
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const errors = [],
  writes = [];
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).first();
const click = (p, name) => button(p, name).click();
const plan = async () =>
  await (
    await fetch(url + "/api/sessions/plan", {
      headers: { Authorization: "Bearer " + key },
    })
  ).json();
async function page() {
  const p = await b.newPage({ viewport: { width: 390, height: 820 } });
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (r.method() === "PUT") writes.push(r.postDataJSON());
  });
  await p.goto(url);
  await p.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
    null,
    { timeout: 45000 },
  );
  await p.evaluate(
    ({ server, key }) =>
      localStorage.setItem("formlab-sync-v1", JSON.stringify({ server, key })),
    { server: new URL(url).origin, key },
  );
  await p.reload();
  await click(p, "Program");
  const toggle = p.getByLabel("Sinkronkan program dengan server pribadi");
  await toggle.check();
  await p.waitForFunction(() =>
    document
      .querySelector(".plan-link small")
      ?.textContent.includes("Tersinkron"),
  );
  return p;
}
async function edit(p, focus) {
  await click(p, "Atur program");
  await p.locator("dialog select").first().selectOption(String(focus));
  await click(p, "Simpan program");
  await p.locator("dialog").waitFor({ state: "hidden" });
}
async function synced(p) {
  await p.waitForFunction(() =>
    document
      .querySelector(".plan-link small")
      ?.textContent.includes("Tersinkron"),
  );
}
try {
  const a = await page();
  const initial = await plan();
  const f = ((initial.plan?.focus ?? 0) + 1) % 3;
  await edit(a, f);
  await synced(a);
  assert.equal((await plan()).plan.focus, f);
  const c = await page();
  assert.equal((await c.evaluate(readLocal, "formlab-plan-v1")).focus, f);
  await c.context().setOffline(true);
  await edit(c, (f + 1) % 3);
  await edit(a, (f + 2) % 3);
  await synced(a);
  await c.context().setOffline(false);
  await c.locator(".plan-conflict").waitFor();
  assert.equal((await plan()).plan.focus, (f + 2) % 3);
  c.once("dialog", (d) => d.accept());
  const published = c.waitForResponse(
    (r) =>
      r.url().endsWith("/api/sessions/plan") && r.request().method() === "PUT",
  );
  await click(c, "Pilih perangkat");
  assert.equal((await published).status(), 204);
  await synced(c);
  assert.equal((await plan()).plan.focus, (f + 1) % 3);
  await click(a, "Sinkronkan sekarang");
  await synced(a);
  assert.equal(
    (await a.evaluate(readLocal, "formlab-plan-v1")).focus,
    (f + 1) % 3,
  );
  await a.context().setOffline(true);
  await click(a, "Progres");
  await click(a, "Catat ukuran");
  await a.getByLabel("Berat (kg)").fill("0");
  await click(a, "Simpan ukuran");
  assert.match(await a.locator("dialog [role=alert]").innerText(), /Berat/);
  await a.getByLabel("Berat (kg)").fill("71,5");
  await click(a, "Simpan ukuran");
  await click(a, "Catat ukuran");
  await a.locator("dialog input[type=date]").fill("2020-01-01");
  await a.getByLabel("Berat (kg)").fill("70.0");
  await click(a, "Simpan ukuran");
  await a.locator("dialog").waitFor({ state: "hidden" });
  await a.reload();
  await click(a, "Progres");
  assert.match(await a.locator(".body-log").innerText(), /\+1.5 kg/);
  assert.match(await a.locator(".coach-focus").innerText(), /3 sesi/);
  await a.locator(".body-log summary").click();
  await a.locator(".body-log .record-link").first().click();
  a.once("dialog", (d) => d.accept());
  await click(a, "Hapus catatan");
  await a.locator("dialog").waitFor({ state: "hidden" });
  assert.doesNotMatch(await a.locator(".body-log").innerText(), /71.5/);
  assert.ok(writes.length >= 3);
  for (const w of writes)
    if (w.plan)
      assert.deepEqual(Object.keys(w.plan).sort(), [
        "custom",
        "days",
        "focus",
        "level",
      ]);
  assert.deepEqual(errors, []);
  console.log(
    "Offline measurements, sync, two-device conflicts and privacy OK",
  );
} finally {
  await b.close();
}
