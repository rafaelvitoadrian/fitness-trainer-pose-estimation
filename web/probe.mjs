import { chromium } from "playwright-core";
import fs from "node:fs";
import { createServer } from "vite";
const s = await createServer({ server: { port: 5160 } });
await s.listen();
let b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
let p = await b.newPage();
p.on("console", (m) => console.log(m.text().slice(0, 180)));
p.on("pageerror", console.log);
try {
  await p.goto("http://localhost:5160/probe.html");
  await p.waitForFunction(() => window.run);
  let frames = await p.evaluate(() => window.run());
  console.log(frames.length, frames.filter((f) => f.p.length).length);
  fs.writeFileSync("src/sample.json", JSON.stringify(frames));
} finally {
  await b.close();
  await s.close();
}
