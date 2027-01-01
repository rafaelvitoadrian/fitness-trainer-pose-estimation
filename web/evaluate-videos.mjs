import { checkLabel, pairLabels } from "./coach-labels.mjs";
import { readLocal } from "./vault-test-helper.mjs";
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
const checkOnly = process.argv.includes("--check-only");
const demo = process.argv.includes("--smoke");
assert.ok(
  checkOnly || demo || process.argv.includes("--accept-mediapipe-metrics"),
  "Read release/Play.md and confirm the MediaPipe disclosure before evaluating independent recordings.",
);
const origin = new URL(process.env.URL || "http://127.0.0.1:8429");
assert.ok(
  ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname) &&
    origin.pathname === "/",
);
assert.ok(Array.isArray(input) && input.length);
const exercises = new Set(
  JSON.parse(
    execFileSync("go", ["run", "./cmd/evaluate", "--template"], {
      encoding: "utf8",
    }),
  ).map((r) => r.exercise),
);
const seen = new Set();
for (const row of input) {
  assert.ok(
    Number.isInteger(row.count) &&
      row.count >= 0 &&
      exercises.has(row.exercise),
    "Missing independent count",
  );
  if (!demo) checkLabel(row);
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
const second = process.argv.indexOf("--second");
let paired;
if (second !== -1) {
  assert.ok(
    !demo && process.argv[second + 1],
    "Mode dua pelatih membutuhkan label independen.",
  );
  const path = realpathSync(process.argv[second + 1]);
  assert.equal(
    dirname(path),
    dirname(manifest),
    "Gunakan direktori yang sama untuk kedua label.",
  );
  paired = pairLabels(input, JSON.parse(readFileSync(path, "utf8")));
}
if (checkOnly) {
  console.log(
    JSON.stringify(
      { mode: "labels-only", clips: input.length, interCoach: paired?.groups },
      null,
      2,
    ),
  );
  process.exit(0);
}
const temp = mkdtempSync(join(tmpdir(), "formlab-frames-"));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const report = {
  mode: demo ? "smoke-only" : "independent-labels",
  clips: input.length,
  ...(paired ? { interCoach: paired.groups, secondModels: {} } : {}),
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
      await page
        .getByRole("button", { name: "Setuju dan lanjut", exact: true })
        .click();
      let session;
      const deadline = Date.now() + 300000;
      while (!session && Date.now() < deadline) {
        await page.waitForTimeout(500);
        const error = await page
          .locator(".toast")
          .textContent({ timeout: 100 })
          .catch(() => null);
        if (error) throw Error(error);
        session = await page.evaluate(readLocal, index + 1);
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
        index,
        file,
        ratio: session.ratio,
        count: row.count,
        ends: row.ends,
        score: row.score,
        exercise: row.exercise,
      });
    }
    await context.close();
    report.models[model] = Object.create(null);
    if (paired) report.secondModels[model] = Object.create(null);
    for (const [angle, rows] of groups) {
      const path = join(temp, "labels.json");
      const evaluate = (items) => {
        writeFileSync(path, JSON.stringify(items), { mode: 0o600 });
        return JSON.parse(
          execFileSync("go", ["run", "./cmd/evaluate", path], {
            encoding: "utf8",
          }),
        );
      };
      report.models[model][angle] = evaluate(rows);
      if (paired)
        report.secondModels[model][angle] = evaluate(
          rows.map((row) => {
            const { ends, count, score } = paired.matched[row.index];
            return { ...row, ends, count, score };
          }),
        );
    }
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  rmSync(temp, { recursive: true });
}
