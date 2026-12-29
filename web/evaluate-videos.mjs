// Use the production offline upload route. Only the extracted landmarks are
// transferred to the local evaluator. This command never uploads any clip.
import { chromium } from "playwright-core";
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  realpathSync,
} from "node:fs";
import { dirname, join, resolve, relative, isAbsolute } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const manifest = realpathSync(process.argv[2]);
const input = JSON.parse(readFileSync(manifest, "utf8"));
const demo = process.argv.includes("--smoke");
const origin = new URL(process.env.URL || "http://127.0.0.1:8429");
assert.ok(
  ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname) &&
    origin.pathname === "/",
);
assert.ok(Array.isArray(input) && input.length);
const seen = new Set();
for (const row of input) {
  assert.ok(
    Number.isInteger(row.count) && row.count >= 0 && row.exercise,
    "Missing independent count",
  );
  assert.ok(
    demo ||
      (row.consent === true &&
        typeof row.coach === "string" &&
        row.coach.trim() &&
        typeof row.angle === "string" &&
        row.angle.trim() &&
        Number.isFinite(row.score) &&
        row.score >= 0 &&
        row.score <= 100),
    "Missing consent, coach, angle or score",
  );
  const file = realpathSync(resolve(dirname(manifest), row.video));
  const rel = relative(dirname(manifest), file);
  assert.ok(
    !rel.startsWith("..") &&
      !isAbsolute(rel) &&
      !seen.has(file) &&
      /\.(mp4|mov|webm)$/i.test(file),
    "Use unique local recordings",
  );
  seen.add(file);
  row.file = file;
}
const temp = mkdtempSync(join(tmpdir(), "formlab-frames-"));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const report = {
  mode: demo ? "smoke-only" : "independent-labels",
  clips: input.length,
  models: {},
};
try {
  for (const model of ["lite", "full", "heavy"]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on("pageerror", (e) => console.error(e.message));
    await page.goto(origin.href);
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
      null,
      { timeout: 60000 },
    );
    await context.setOffline(true);
    await page.reload();
    const groups = new Map();
    for (const [index, row] of input.entries()) {
      console.error(model, index + 1, "/", input.length);
      await page.locator("#upload").setInputFiles(row.file);
      await page.locator("dialog select").first().selectOption(row.exercise);
      await page.locator("input[name=model][value=" + model + "]").check();
      await page
        .getByRole("button", { name: "Analisis video", exact: true })
        .click();
      let session;
      const deadline = Date.now() + 300000;
      while (!session && Date.now() < deadline) {
        await page.waitForTimeout(500);
        session = await page.evaluate(
          (expected) =>
            new Promise((resolve, reject) => {
              const failure = document.querySelector(".toast")?.innerText;
              if (failure) return reject(Error(failure));
              const r = indexedDB.open("formlab-v1", 2);
              r.onerror = () => reject(r.error);
              r.onsuccess = () => {
                const db = r.result;
                const tx = db.transaction(["history", "sessions"]);
                tx.onabort = () => reject(tx.error);
                tx.oncomplete = () => db.close();
                const h = tx.objectStore("history").getAll();
                h.onsuccess = () => {
                  if (h.result.length !== expected) return resolve(null);
                  const last = h.result.sort((a, b) => b.date - a.date)[0];
                  const req = tx.objectStore("sessions").get(last.id);
                  req.onsuccess = () => {
                    if (!req.result) return reject(Error("Session missing"));
                    const { ratio, frames, exercise, model } = req.result;
                    resolve({ ratio, frames, exercise, model });
                  };
                };
              };
            }),
          index + 1,
        );
      }
      assert.ok(session, "Video analysis timed out");
      assert.ok(
        session.exercise === row.exercise &&
          session.model === model &&
          session.frames.length,
      );
      const file = index + ".json";
      writeFileSync(join(temp, file), JSON.stringify(session.frames), {
        mode: 0o600,
      });
      const group = row.angle || "sample";
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push({
        file,
        ratio: session.ratio,
        count: row.count,
        score: row.score,
        exercise: row.exercise,
      });
    }
    await context.close();
    report.models[model] = Object.create(null);
    for (const [angle, rows] of groups) {
      const path = join(temp, "labels.json");
      writeFileSync(path, JSON.stringify(rows));
      report.models[model][angle] = JSON.parse(
        execFileSync("go", ["run", "./cmd/evaluate", path], {
          encoding: "utf8",
        }),
      );
    }
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  rmSync(temp, { recursive: true });
}
