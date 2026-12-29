// Hash the compiled entry points, inference binaries and local audio together.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => (f.parentPath + "/" + f.name).slice(4))
  .filter((f) => f != "/sw.js" && f != "/NOTICE.txt")
  .sort();
const code = readFileSync("worker.js", "utf8");
const hash = createHash("sha256").update(code);
for (const f of files) hash.update(f).update(readFileSync("dist" + f));
writeFileSync(
  "dist/sw.js",
  "const CACHE='formlab-" +
    hash.digest("hex") +
    "', FILES=" +
    JSON.stringify(files.map((f) => (f === "/index.html" ? "/" : f))) +
    ";\n" +
    code,
);
