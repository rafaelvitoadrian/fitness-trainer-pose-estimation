// Run against a disposable, empty server with FORMLAB_SYNC_KEY configured.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import https from "node:https";
import http from "node:http";
const url = process.env.URL;
const key = process.env.FORMLAB_SYNC_KEY;
assert.ok(["127.0.0.1", "localhost"].includes(new URL(url).hostname) && key);
const frames = JSON.parse(
  readFileSync(new URL("./src/sample.json", import.meta.url)),
);
const dir = mkdtempSync(tmpdir() + "/formlab-");
execFileSync(
  "openssl",
  [
    "req",
    "-x509",
    "-nodes",
    "-newkey",
    "rsa:2048",
    "-keyout",
    dir + "/key",
    "-out",
    dir + "/crt",
    "-subj",
    "/CN=localhost",
    "-days",
    "1",
  ],
  { stdio: "ignore" },
);
let legacy = true;
const proxy = https.createServer(
  { key: readFileSync(dir + "/key"), cert: readFileSync(dir + "/crt") },
  (req, res) => {
    if (legacy && req.method === "PUT") {
      req.resume();
      res.writeHead(400, { "Access-Control-Allow-Origin": app });
      res.end("invalid session");
      return;
    }
    const upstream = http.request(
      new URL(req.url, url),
      { method: req.method, headers: req.headers },
      (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      },
    );
    req.pipe(upstream);
  },
);
await new Promise((ok) => proxy.listen(0, "127.0.0.1", ok));
const server = "https://127.0.0.1:" + proxy.address().port;
const app = "https://appassets.androidplatform.net";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-features=LocalNetworkAccessChecks"],
});
const errors = [],
  put = [];
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).first().click();
async function open(mobile) {
  const p = await b.newPage({
    ignoreHTTPSErrors: true,
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1366, height: 980 },
  });
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (r.method() === "PUT") put.push(r.postDataJSON());
  });
  if (mobile)
    await p.route(app + "/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      const response = await p.request.get(url + path);
      // Simulate the legacy packaged origin with its explicitly selected
      // HTTPS server. The normal web page must keep the real server CSP.
      const headers = response.headers();
      if (headers["content-security-policy"])
        headers["content-security-policy"] = headers[
          "content-security-policy"
        ].replace("connect-src 'self'", "connect-src 'self' " + server);
      await route.fulfill({ response, headers });
    });
  if (mobile) {
    await p.goto(app + "/health");
    await seed(p);
  }
  await p.goto(mobile ? app : url);
  await click(p, "Riwayat");
  return p;
}
async function connect(p, mobile) {
  await p.locator(".connection").click();
  if (mobile) await p.getByLabel("Alamat server").fill(server);
  await p.getByLabel("Kunci pribadi").fill(key);
  await click(p, "Hubungkan dan gabungkan");
  if (mobile) {
    await p
      .locator("dialog")
      .getByText(/Penanda ditolak/)
      .waitFor();
    legacy = false;
    await click(p, "Sinkronkan sekarang");
  }
  await p
    .locator("dialog")
    .getByText(/Tersinkron/)
    .waitFor();
  await click(p, "Tutup");
}
async function seed(p) {
  await p.evaluate(
    (frames) =>
      new Promise((ok, fail) => {
        const db = indexedDB.open("formlab-v1", 1);
        db.onupgradeneeded = () => db.result.createObjectStore("sessions");
        db.onsuccess = () => {
          const tx = db.result.transaction("sessions", "readwrite");
          const id = crypto.getRandomValues(new Uint32Array(4)).join("-");
          tx.objectStore("sessions").put(
            {
              id,
              name: "private.mp4",
              blob: new Blob(["secret"]),
              exercise: "bicep_curl",
              kg: 12.5,
              marks: Array.from({ length: 34 }, (_, t) => ({
                t,
                x: 0.4,
                y: 0.2,
              })),
              goal: 10,
              sets: 2,
              frames,
              duration: 39.52,
              width: 920,
              ratio: 920 / 556,
              date: Date.now(),
            },
            id,
          );
          tx.oncomplete = () => {
            db.result.close();
            ok();
          };
          tx.onabort = () => fail(tx.error);
        };
      }),
    frames,
  );
}
try {
  const phone = await open(true),
    web = await open(false);

  assert.equal(put.length, 0);
  await connect(phone, true);
  assert.equal(put.length, 2);
  assert.deepEqual(put[0], put[1]);
  assert.equal(put[0].marks.length, 34);
  assert.ok(!("name" in put[0] || "blob" in put[0]));
  await connect(web, false);
  for (const p of [phone, web]) {
    await p.getByText(/Bicep Curl · 19 rep · A/).waitFor();
    assert.match(await p.locator(".item").first().innerText(), /12.5 kg/);
    assert.match(await p.locator(".item").first().innerText(), /91\/100/);
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    await p.screenshot({
      path: p === phone ? "/tmp/sync-phone.png" : "/tmp/sync-desktop.png",
      fullPage: true,
    });
  }
  await web.locator(".item button").first().click();
  await web.getByText("Putar pose").waitFor();
  await click(web, "Putar");
  await click(web, "Jeda");
  await click(web, "Riwayat");
  await phone.context().setOffline(true);
  phone.on("dialog", (d) => d.accept());
  await click(phone, "Hapus sesi");
  await phone.locator(".item").waitFor({ state: "detached" });
  await phone.context().setOffline(false);
  await phone.evaluate(() => window.dispatchEvent(new Event("online")));
  await phone
    .locator(".connection")
    .getByText(/Tersinkron/)
    .waitFor();
  await click(web, "Riwayat");
  await web.locator(".item").waitFor({ state: "detached" });
  assert.equal(put.length, 2);
  assert.deepEqual(errors, []);
  console.log(
    "OK: Android origin via HTTPS, web, 19 reps / 91 / A, offline delete, media excluded",
  );
} finally {
  await b.close();
  proxy.close();
}
