import { initVault, seal, unseal, database, transaction } from "./vault.js";
export const time = (n) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
export const degree = (x) => (x >= 0 ? Math.round(x) + "°" : "—");
export const pos = (frames, t) => {
  let i = 0,
    j = frames.length;
  while (i < j) {
    let k = (i + j) >> 1;
    if (frames[k].t <= t + 0.001) i = k + 1;
    else j = k;
  }
  return Math.max(0, i - 1);
};
export async function boot() {
  const go = new Go();
  let src = await fetch("/engine.wasm");
  const { instance } = await WebAssembly.instantiate(
    await src.arrayBuffer(),
    go.importObject,
  );
  go.run(instance);
  return JSON.parse(window.gerakRules);
}
export function analyze(
  exercise,
  ratio,
  frames,
  goal,
  coach = goal !== undefined,
) {
  const output = window.gerakAnalyze(
    JSON.stringify({
      exercise,
      ratio,
      frames,
      goal,
      coach,
    }),
  );
  if (!output) throw Error("Data gerakan tidak valid.");
  return JSON.parse(output);
}
// Keep compact history entries separate from pose arrays. A background
// sync should not load or score months of camera data on a phone.
function summary(s) {
  if (s.deleted) return { id: s.id, deleted: true };
  const a = analyze(s.exercise, s.ratio, s.frames, s.goal || 0, false);
  const { id, date, updated, example, exercise, kg, sets, goal } = s;
  return {
    id,
    date,
    updated,
    example,
    exercise,
    kg,
    sets,
    goal,
    scoring: 3,
    count: a.Reps.length,
    unit: a.Unit,
    grade: a.Grade,
    score: a.Score,
    parts: a.Parts || {},
    qualified: s.sets > 0 && a.Completed >= s.sets,
  };
}

let journal;
const tables = ["sessions", "history"];
let queue = Promise.resolve();
function lock(fn) {
  if (navigator.locks) return navigator.locks.request("formlab-journal", fn);
  const next = queue.then(fn, fn);
  queue = next.catch(() => {});
  return next;
}
async function write(id, record, info) {
  const [body, head] = await Promise.all([
    seal("sessions:" + id, record),
    seal("history:" + id, info),
  ]);
  await transaction(journal, tables, "readwrite", (s) => {
    s("sessions").put(body, id);
    s("history").put(head, id);
  });
}
const get = (table, id) =>
  transaction(journal, [table], "readonly", (s) => s(table).get(id));
async function list() {
  const entries = [];
  await transaction(journal, ["history"], "readonly", (s) => {
    const req = s("history").openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (c) {
        entries.push([c.key, c.value]);
        c.continue();
      }
    };
  });
  return entries;
}
export async function initJournal() {
  await initVault();
  journal = await database("formlab-v1", 2, (db, old, tx) => {
    const index = db.createObjectStore("history");
    if (!old) {
      db.createObjectStore("sessions");
      return;
    }
    const req = tx.objectStore("sessions").openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (c) {
        index.put(summary(c.value), c.key);
        c.continue();
      }
    };
  });
  // A crash can only leave whole rows to be migrated on the next launch.
  await lock(async () => {
    for (const [id, row] of await list()) {
      const head = await unseal("history:" + id, row);
      if (row.bytes && (head.deleted || head.scoring === 3)) continue;
      const record = await unseal("sessions:" + id, await get("sessions", id));
      if (record) await write(id, record, summary(record));
    }
  });
}
export async function store(op, id, value) {
  if (op === "getAll")
    return Promise.all(
      (await list()).map(([key, row]) => unseal("history:" + key, row)),
    );
  if (op === "get") return unseal("sessions:" + id, await get("sessions", id));
  return lock(async () => {
    if (op === "delete")
      return transaction(journal, tables, "readwrite", (s) => {
        for (const table of tables) s(table).delete(id);
      });
    const current = await unseal("history:" + id, await get("history", id));
    if (op === "put") {
      if (current?.deleted) throw Error("Sesi sudah dihapus.");
      value = {
        ...value,
        date: current?.date || value.date,
        updated: Math.max(
          value.updated,
          (current?.updated || current?.date || 0) + 1,
        ),
      };
    } else if (op === "restore") {
      if (current) return false;
    } else if (
      !value.deleted &&
      (current?.deleted || (current?.updated || current?.date) >= value.updated)
    )
      return;
    await write(id, value, summary(value));
    return true;
  });
}
export async function download(blob, name) {
  if (window.Formlab) {
    let reader = new FileReader();
    reader.onload = () =>
      window.Formlab.save(name, reader.result.split(",")[1]);
    reader.readAsDataURL(blob);
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function csv(report, frames) {
  const rows = [
    [
      "Nomor",
      "Satuan",
      "Sisi",
      "Mulai",
      "Akhir",
      "Sudut",
      "Lutut",
      "Kemiringan badan",
      "Skor",
      "Grade",
      "Saran",
      "Sinyal pose (%)",
      "Target",
      "Pribadi",
      "Estimasi 3D",
      "Set",
      "Rentang (derajat)",
      "Laju (derajat/dtk)",
      "Selisih sisi (derajat)",
      "Peringatan",
    ],
    ...report.Reps.map((r, i) => [
      i + 1,
      report.Unit,
      r.Side,
      r.Start,
      r.End,
      r.Angle,
      ...["Knee", "Back"].map((k) => {
        const n = report.Readings[pos(frames, r.Peak)][k];
        return n >= 0 ? n : "";
      }),
      r.Score,
      r.Grade,
      r.Cue,
      r.Confidence,
      r.Target ?? "",
      r.Target == null ? "" : r.Personal ? "Ya" : "Tidak",
      r.Angle3D ?? "",
      r.Set,
      report.Unit === "dtk" ? "" : r.Arc,
      report.Unit === "dtk" ? "" : r.Speed,
      r.Gap ?? "",
      r.Decline ? "Skor turun" : r.Slowdown ? "Rentang dan laju turun" : "",
    ]),
  ];
  download(
    new Blob([rows.map((r) => r.join(";")).join("\n")], { type: "text/csv" }),
    "formlab.csv",
  );
}
export function speed(points, w, h, cm) {
  if (points.length < 4) return null;
  const distance = (a, b) => Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);
  const scale = distance(points[0], points[1]),
    dt = points[3].t - points[2].t;
  if (scale < 3 || dt <= 0 || cm <= 0) return null;
  return (distance(points[2], points[3]) * cm) / 100 / scale / dt;
}
