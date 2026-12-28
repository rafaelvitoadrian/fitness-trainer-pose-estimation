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
export function analyze(exercise, ratio, frames) {
  const output = window.gerakAnalyze(
    JSON.stringify({ exercise, ratio, frames }),
  );
  if (!output) throw Error("Data gerakan tidak valid.");
  return JSON.parse(output);
}
export function store(op, id, value) {
  return new Promise((resolve, reject) => {
    const db = indexedDB.open("formlab-v1", 1);
    db.onupgradeneeded = () => db.result.createObjectStore("sessions");
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      let tx = db.result.transaction(
        "sessions",
        op === "getAll" ? "readonly" : "readwrite",
      );
      let table = tx.objectStore("sessions");
      let req =
        op === "put"
          ? table.put(value, id)
          : op === "delete"
            ? table.delete(id)
            : table.getAll();
      tx.oncomplete = () => {
        resolve(req.result);
        db.result.close();
      };
      tx.onabort = () => reject(tx.error);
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
