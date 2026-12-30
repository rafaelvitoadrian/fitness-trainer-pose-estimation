import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ acceptDownloads: true });
let errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e.message);
});
p.on("response", (r) => {
  if (r.status() >= 400) console.log(r.status(), r.url());
});
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
try {
  await p.goto(process.env.URL || "http://127.0.0.1:8282/");
  await p
    .locator("#upload")
    .setInputFiles(
      fileURLToPath(new URL("./public/sample.mp4", import.meta.url)),
    );
  await click("Analisis video");
  await click("Setuju dan lanjut");
  await p
    .getByText("Video lokal", { exact: true })
    .waitFor({ timeout: 160000 });
  console.log(
    "Upload",
    await p.locator(".summarybody").innerText(),
    await p.locator(".strip button").count(),
  );
  assert.ok((await p.locator(".strip button").count()) > 5);
  await p.locator(".strip button").nth(2).click();
  for (let i = 0; i < 3; i++) {
    await click("Pembanding");
    await p.waitForTimeout(160);
  }
  for (let name of ["GIF pose", "Unduh CSV"]) {
    const [dl] = await Promise.all([p.waitForEvent("download"), click(name)]);
    await dl.saveAs("/tmp/" + dl.suggestedFilename());
  }
  await click("Lihat laporan");
  await p.emulateMedia({ media: "print" });
  await p.pdf({ path: "/tmp/formlab.pdf" });
  await p.emulateMedia({ media: "screen" });
  await click("Ekspor video beranotasi");
  await p.waitForTimeout(2500);
  const [dl] = await Promise.all([
    p.waitForEvent("download"),
    click("Akhiri rekaman"),
  ]);
  await dl.saveAs("/tmp/formlab.webm");
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
