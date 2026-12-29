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
    count: a.Reps.length,
    unit: a.Unit,
    grade: a.Grade,
    score: a.Score,
    parts: a.Parts || {},
    qualified: s.sets > 0 && a.Completed >= s.sets,
  };
}

export function store(op, id, value) {
  return new Promise((resolve, reject) => {
    const db = indexedDB.open("formlab-v1", 2);
    db.onupgradeneeded = (event) => {
      const index = db.result.createObjectStore("history");
      if (event.oldVersion === 0) {
        db.result.createObjectStore("sessions");
        return;
      }
      // Migrate existing 1.0 workouts one at a time.
      const cursor = db.transaction.objectStore("sessions").openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        index.put(summary(row.value), row.key);
        row.continue();
      };
    };
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const tx = db.result.transaction(
        ["sessions", "history"],
        op === "getAll" || op === "get" ? "readonly" : "readwrite",
      );
      const sessions = tx.objectStore("sessions"),
        index = tx.objectStore("history");
      let req;
      if (op === "getAll") req = index.getAll();
      else if (op === "get") req = sessions.get(id);
      else if (op === "delete") {
        req = sessions.delete(id);
        index.delete(id);
      } else {
        req = index.get(id);
        req.onsuccess = () => {
          const current = req.result;
          if (op === "put") {
            if (current?.deleted) {
              tx.abort();
              return;
            }
            value = {
              ...value,
              date: current?.date || value.date,
              updated: Math.max(
                value.updated,
                (current?.updated || current?.date || 0) + 1,
              ),
            };
          } else if (
            !value.deleted &&
            (current?.deleted ||
              (current?.updated || current?.date) >= value.updated)
          )
            return;
          index.put(summary(value), id);
          sessions.put(value, id);
        };
      }
      tx.oncomplete = () => {
        resolve(req.result);
        db.result.close();
      };
      tx.onabort = () => {
        db.result.close();
        reject(tx.error);
      };
    };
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
