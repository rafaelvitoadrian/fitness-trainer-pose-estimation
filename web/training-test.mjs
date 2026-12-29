// Offline upgrade: compact, pre-existing sessions and a new local program.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  timezoneId: "Asia/Jakarta",
});
p.setDefaultTimeout(8000);
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
const button = (name) => p.getByRole("button", { name, exact: true }).first();
const click = (name) => button(name).click();
const monday = () => p.locator(".week-plan .train-day").first().click();
const widths = async (name) => {
  for (const width of [320, 390, 641, 768, 781, 950, 1024, 1366]) {
    await p.setViewportSize({ width, height: 900 });
    await p.waitForTimeout(250); // Wait for navigation spacing to settle after a resize.
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
      name + " overflow at " + width,
    );
    if (width === 390 || width === 1366)
      await p.screenshot({
        path: "/tmp/" + name + "-" + width + ".png",
        fullPage: true,
      });
  }
};
try {
  await p.goto(process.env.URL || "http://127.0.0.1:8080");
  await p.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
    null,
    { timeout: 45000 },
  );
  await p.context().setOffline(true);
  await p.reload();
  await click("Program");
  await click("Atur program");
  for (const i of [0, 2, 4])
    await p.locator(".edit-days button").nth(i).click();
  assert.ok(await button("Simpan program").isDisabled());
  await p.locator(".edit-days button").first().click();
  await click("Simpan program");
  await monday();
  await click("Ubah latihan");
  const marked = p.locator('.move-options [aria-pressed="true"]');
  while (await marked.count()) await marked.first().click();
  assert.ok(await button("Simpan latihan").isDisabled());
  for (const name of ["Squat", "Plank"])
    await p
      .locator(".move-options button")
      .filter({ hasText: new RegExp("^" + name + "[+0-9]") })
      .first()
      .click();
  await click("Simpan latihan");
  // Use local dates around midnight to catch UTC conversions on either side.
  await p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("formlab-v1", 2);
        req.onsuccess = () => {
          const tx = req.result.transaction("history", "readwrite");
          tx.oncomplete = () => {
            req.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
          for (const [id, offset, score] of [
            ["a", 0, 90],
            ["b", 1, 88],
            ["c", 28, 75],
            ["sample", 0, 100],
            ["del", 0, 100],
          ]) {
            const d = new Date();
            d.setDate(d.getDate() - offset);
            d.setHours(0, 5, 0, 0);
            tx.objectStore("history").put(
              {
                id,
                date: d.valueOf(),
                exercise: "squat",
                kg: 5,
                goal: 8,
                count: 16,
                sets: 2,
                score,
                unit: "rep",
                grade: "A",
                parts: id === "c" ? {} : { Postur: 84 },
                deleted: id === "del",
              },
              id,
            );
          }
        };
      }),
  );
  await p.reload();
  await click("Program");
  await monday();
  await p.getByText(/2 × 9 rep/).waitFor();
  assert.equal(await p.locator(".train-move").count(), 2);
  assert.match(
    await p.locator(".heading").first().innerText(),
    /1 hari per minggu/,
  );
  await widths("program");
  const month = p.locator(".calendar-head h2");
  const initial = await month.innerText();
  await click("Bulan sebelumnya");
  assert.notEqual(await month.innerText(), initial);
  await click("Bulan berikutnya");
  assert.equal(await month.innerText(), initial);
  await click("Hari ini");
  assert.equal(await p.locator("aside .record-link").count(), 1);
  await monday();
  await click("Mulai Squat");
  for (const [name, value] of [
    ["Repetisi per set", "9"],
    ["Set", "2"],
    ["Beban tambahan", "5"],
  ]) {
    assert.equal(
      await p.getByRole("spinbutton", { name, exact: true }).inputValue(),
      value,
    );
  }
  await click("Tutup");
  await click("Progres");
  await p.locator(".tech").waitFor();
  assert.match(await p.locator(".streak").innerText(), /2 hari.*3 sesi/s);
  const delta = async () =>
    p.locator(".tech tbody tr").first().locator("td").allTextContents();
  assert.deepEqual((await delta()).slice(-3), ["75", "89", "+14"]);
  assert.equal(await p.locator("#technique .record-link").count(), 3);
  assert.equal(await p.locator(".badges .won").count(), 2);
  await widths("progress");
  await click("7 hari");
  assert.deepEqual((await delta()).slice(-3), ["—", "89", "—"]);
  await click("90 hari");
  await click("Punggung · 0");
  await click("Deadlift");
  assert.equal(await p.locator("#technique select").inputValue(), "deadlift");
  assert.equal(await p.locator(".tech").count(), 0);
  await p
    .locator(".map-art g")
    .filter({ hasText: "Dada" })
    .first()
    .locator("path")
    .first()
    .click();
  assert.equal(await button("Dada · 0").getAttribute("aria-pressed"), "true");
  await click("Program");
  await monday();
  await click("Ubah latihan");
  await click("Gunakan susunan otomatis");
  await p.locator("dialog").waitFor({state:"hidden"});
  assert.equal(await p.locator(".train-move").count(), 3);
  assert.deepEqual(errors, []);
  console.log(
    "Program, calendar, progressive goals, records, muscle map and technique offline OK",
  );
} catch (e) {
  console.error((await p.locator("body").innerText()).slice(-850));
  throw e;
} finally {
  await browser.close();
}
