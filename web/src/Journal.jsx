import React, { useState } from "react";
import {
  Cloud,
  CloudOff,
  Trash2,
  RefreshCw,
  Video,
  ChevronRight,
} from "lucide-react";
import { android, connection, settings } from "./sync";
import { store } from "./core";

export function SyncForm({ sync, status }) {
  const cfg = settings();
  const [key, setKey] = useState("");
  const [server, setServer] = useState(android ? "" : location.origin);
  const [message, warn] = useState("");
  return (
    <>
      <p>
        Sinkronisasi pribadi untuk satu orang. Gunakan server dan kunci yang
        sama di web dan HP.
      </p>
      {cfg ? (
        <strong className="host">{cfg.server}</strong>
      ) : (
        <>
          <label className="field">
            Alamat server
            <input
              type="url"
              value={server}
              placeholder="https://gym.contoh.id"
              readOnly={!android}
              onChange={(e) => setServer(e.target.value)}
            />
          </label>
          <label className="field">
            Kunci pribadi
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="FORMLAB_SYNC_KEY"
            />
          </label>
        </>
      )}
      <p>
        Semua sesi pribadi, termasuk titik tubuh, tanggal, target, beban dan
        penanda, digabungkan ke server. Video dan nama berkas tetap di
        perangkat. Penghapusan berlaku di semua perangkat terhubung.
      </p>
      {!cfg && (
        <p>
          Kunci disimpan di perangkat ini. Hubungkan hanya perangkat dan server
          tepercaya.
        </p>
      )}
      <small role="status" className={message || status.error ? "failure" : ""}>
        {message || status.text}
      </small>
      <button
        className="green full"
        disabled={status.busy}
        onClick={() => {
          warn("");
          try {
            sync.run(cfg || connection(server, key));
            setKey("");
          } catch (e) {
            warn(e.message);
          }
        }}
      >
        <RefreshCw />
        {cfg ? "Sinkronkan sekarang" : "Hubungkan dan gabungkan"}
      </button>
      {cfg && (
        <button
          className="white full"
          onClick={() => {
            setServer(cfg.server);
            sync.disconnect();
          }}
        >
          Putuskan koneksi
        </button>
      )}
      {cfg && (
        <p>
          Memutus koneksi menghapus kunci lokal. Riwayat di perangkat dan server
          tetap ada.
        </p>
      )}
    </>
  );
}

export function Journal({
  history,
  rules,
  reset,
  initial,
  dialog,
  status,
  sync,
  refresh,
  toastMsg,
  start,
}) {
  const [filter, pick] = useState("");
  const cfg = settings();
  async function replay(id) {
    try {
      const session = await store("get", id);
      if (!session || session.deleted) {
        refresh();
        return;
      }
      reset(session);
    } catch {
      toastMsg("Sesi tidak dapat dibuka.");
    }
  }
  const shown = history.filter((s) => !filter || s.exercise === filter);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - 6 + i);
    const next = new Date(d);
    next.setDate(d.getDate() + 1);
    const sessions = shown.filter(
      (s) => !s.example && s.date >= d && s.date < next,
    );
    return {
      name: d.toLocaleDateString("id-ID", { weekday: "short" }),
      sessions,
    };
  });
  const week = days.flatMap((day) => day.sessions);
  const sum = (unit) =>
    week.reduce((n, r) => (r.unit === unit ? n + r.count : n), 0);
  const scores = week.filter((r) => r.score != null);
  const avg = scores.length
    ? Math.round(scores.reduce((v, r) => v + r.score, 0) / scores.length)
    : "—";
  const max = Math.max(1, ...days.map((d) => d.sessions.length));
  async function remove(s) {
    const everywhere = settings() && !s.example;
    if (
      !confirm(
        everywhere
          ? "Hapus sesi dari server dan semua perangkat terhubung?"
          : "Hapus sesi ini dari perangkat?",
      )
    )
      return;
    try {
      if (everywhere) await store("merge", s.id, { id: s.id, deleted: true });
      else await store("delete", s.id);
      refresh();
      sync.run();
    } catch {
      toastMsg("Gagal menghapus sesi.");
    }
  }
  return (
    <>
      <div className="row heading">
        <h1>Riwayat latihan</h1>
        <div className="actions">
          <button className="white" onClick={() => reset(initial)}>
            Video contoh
          </button>
          <button
            className="green"
            onClick={() => start(filter || "bicep_curl")}
          >
            <Video />
            Mulai kamera
          </button>
        </div>
      </div>
      <div className="logbook">
        <section className="week">
          <h2>7 hari terakhir</h2>
          <p>
            {filter ? rules.find((r) => r.ID === filter).Name : "Semua latihan"}{" "}
            · Tanpa sesi contoh
          </p>
          <div className="bars">
            {days.map((d) => (
              <div key={d.name}>
                <b>{d.sessions.length}</b>
                <i
                  style={{
                    height: 4 + (68 * d.sessions.length) / max,
                    opacity: d.sessions.length ? 1 : 0.18,
                  }}
                />
                <small>{d.name}</small>
              </div>
            ))}
          </div>
          <div className="totals">
            {[
              [week.length, "Sesi"],
              [sum("rep"), "Repetisi"],
              [sum("dtk"), "Detik tahan"],
              [avg, "Skor rata-rata"],
            ].map(([n, label]) => (
              <div key={label}>
                <b>{n}</b>
                {label}
              </div>
            ))}
          </div>
        </section>
        <section className="card diary">
          <button
            className="row connection"
            onClick={() => dialog("Sinkronisasi")}
          >
            {cfg ? <Cloud /> : <CloudOff />}
            <span>
              Sinkronisasi
              <small className={status.error ? "failure" : ""}>
                {status.text ||
                  (cfg ? "Terhubung" : "Lokal · Hubungkan perangkat")}
              </small>
            </span>
            <ChevronRight />
          </button>
          <label className="field">
            Jenis latihan
            <select value={filter} onChange={(e) => pick(e.target.value)}>
              <option value="">Semua latihan</option>
              {rules.map((r) => (
                <option key={r.ID} value={r.ID}>
                  {r.Name}
                </option>
              ))}
            </select>
          </label>
          <p>
            {shown.length
              ? "Pilih sesi untuk melihat ulang pose dan skor."
              : "Belum ada sesi. Mulai kamera untuk mencatat latihan."}
          </p>
          {shown.map((s) => (
            <div key={s.id} className="item row">
              <button onClick={() => replay(s.id)}>
                {rules.find((r) => r.ID === s.exercise).Name} · {s.count}{" "}
                {s.unit} · {s.grade}
                <small>
                  {s.example ? "Contoh · " : ""}
                  {new Date(s.date).toLocaleString("id-ID", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {s.kg ? " · " + s.kg + " kg" : ""}
                </small>
                {(s.score != null || s.goal) && (
                  <small>
                    {s.score != null ? "Skor " + s.score + "/100" : ""}
                    {s.goal
                      ? "  Target " + s.sets + " × " + s.goal + " " + s.unit
                      : ""}
                  </small>
                )}
              </button>
              <button
                className="icon"
                aria-label="Hapus sesi"
                onClick={() => remove(s)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
