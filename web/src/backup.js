import { utf8, decode, random, vault } from "./vault.js";
import { analyze, store } from "./core.js";
import { payload } from "./sync.js";

const limit = 16 * 1024 * 1024;
const magic = utf8.encode("FLB1");
const planKey = "formlab-plan-v1",
  bodyKey = "formlab-body-v1";
async function derive(pass, salt) {
  if (pass.length < 12 || pass.length > 128)
    throw Error("Panjang kata sandi 12–128 karakter.");
  const material = await crypto.subtle.importKey(
    "raw",
    utf8.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function backup(pass) {
  const meta = {
    body: JSON.parse(vault.getItem(bodyKey) || "{}"),
    plan: JSON.parse(vault.getItem(planKey)),
  };
  const lines = [JSON.stringify(meta)];
  let length = utf8.encode(lines[0]).length;
  for (const entry of await store("getAll")) {
    if (entry.deleted || entry.example || entry.id === "sample") continue;
    const s = await store("get", entry.id);
    if (!s || s.deleted) continue;
    const line = JSON.stringify(payload(s));
    length += utf8.encode(line).length + 1;
    if (length > limit) throw Error("Cadangan melampaui batas 16 MiB.");
    lines.push(line);
  }
  if (length > limit) throw Error("Cadangan melampaui batas 16 MiB.");
  const salt = random(16),
    iv = random(12);
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: magic },
    await derive(pass, salt),
    utf8.encode(lines.join("\n")),
  );
  return new Blob([magic, salt, iv, bytes], {
    type: "application/octet-stream",
  });
}
const check = (ok) => {
  if (!ok) throw Error("Format cadangan tidak valid.");
};
function validate(line) {
  const s = payload(JSON.parse(line));
  check(
    /^\d{1,10}(-\d{1,10}){3}$/.test(s.id) &&
      Number.isSafeInteger(s.date) &&
      s.date > 0 &&
      Number.isSafeInteger(s.updated) &&
      s.updated >= s.date &&
      s.updated <= 8640000000000000,
  );
  check(
    s.width > 0 &&
      s.width <= 32768 &&
      s.duration >= 0 &&
      s.duration <= 601 &&
      Array.isArray(s.frames) &&
      s.frames.length,
  );
  check(!s.model || ["full", "heavy", "lite"].includes(s.model));
  check(
    (s.sets ?? 0) >= 0 &&
      (s.sets ?? 0) <= 10 &&
      (s.goal ?? 0) >= 0 &&
      (s.goal ?? 0) <= 150,
  );
  check(
    !s.marks ||
      (Array.isArray(s.marks) &&
        s.marks.length <= 34 &&
        s.marks.every((m) => [m.x, m.y, m.t].every(Number.isFinite))),
  );
  analyze(s.exercise, s.ratio, s.frames, s.goal || 0, false);
  return s;
}
export async function restore(pass, file) {
  check(file.size > 48 && file.size <= limit + 48);
  const bytes = new Uint8Array(await file.arrayBuffer());
  check(magic.every((b, i) => bytes[i] === b));
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(20, 32), additionalData: magic },
    await derive(pass, bytes.slice(4, 20)),
    bytes.subarray(32),
  );
  const [first, ...lines] = decode(plain).split("\n");
  const { body, plan } = JSON.parse(first);
  const next = JSON.parse(vault.getItem(bodyKey) || "{}");
  const bounds = { kg: 600, arm: 150, thigh: 200, waist: 300, chest: 300 };
  for (const [date, row] of Object.entries(body)) {
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        new Date(date).toISOString().startsWith(date) &&
        Object.keys(row).length,
    );
    for (const [k, n] of Object.entries(row))
      check(
        Object.hasOwn(bounds, k) &&
          Number.isFinite(n) &&
          n > 0 &&
          n <= bounds[k] &&
          Number.isInteger(n * 10),
      );
    next[date] ??= row;
  }
  if (plan)
    check(
      plan.days?.length &&
        plan.custom &&
        JSON.parse(
          window.gerakTraining(JSON.stringify({ today: "2000-01-01", plan })),
        ),
    );
  const ids = new Set();
  for (const line of lines) {
    const s = validate(line);
    check(!ids.has(s.id));
    ids.add(s.id);
  }
  let count = 0;
  for (const line of lines) {
    const s = payload(JSON.parse(line));
    if (await store("restore", s.id, { ...s, name: "Cadangan" })) count++;
  }
  await vault.setItem(bodyKey, JSON.stringify(next));
  if (plan && !vault.getItem(planKey))
    await vault.setItem(planKey, JSON.stringify(plan));
  return count;
}
