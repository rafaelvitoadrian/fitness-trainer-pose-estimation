import { vault } from "./vault.js";
import React, { useState, useEffect } from "react";
import { settings } from "./sync";
import { planLink, setLink, planKey } from "./program";
import { Ruler, RefreshCw } from "lucide-react";

export function ProgramSync({ run, status }) {
  const [link, reload] = useState(planLink);
  const [saving, setSaving] = useState(false);
  async function changeLink(value, plan) {
    setSaving(true);
    try {
      if (plan) await vault.setItem(planKey, JSON.stringify(plan));
      await setLink(value);
      if (value) await run();
    } catch {
      reload(planLink());
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    const update = () => reload(planLink());
    window.addEventListener("formlab-plan", update);
    return () => window.removeEventListener("formlab-plan", update);
  }, []);
  if (!settings())
    return (
      <small className="link-note">
        Untuk berbagi jadwal antarperangkat, hubungkan server di Riwayat →
        Sinkronisasi.
      </small>
    );
  const conflict = link?.conflict;
  return (
    <section className="plan-link">
      <label>
        <input
          type="checkbox"
          checked={!!link}
          disabled={saving || !!status.busy}
          onChange={(e) => {
            changeLink(e.target.checked ? {} : null);
          }}
        />{" "}
        Sinkronkan program dengan server pribadi
      </label>
      {link && (
        <>
          <small role="status">
            {saving
              ? "Menyinkronkan…"
              : conflict
                ? "Jadwal berubah di kedua perangkat. Pilih versi yang ingin dipertahankan."
                : status.text || "Menunggu koneksi"}
          </small>
          {conflict ? (
            <div className="plan-conflict">
              {[
                ["Perangkat", JSON.parse(vault.getItem(planKey))],
                ["Server", conflict.plan],
              ].map(([source, p], i) => (
                <div key={source}>
                  <b>{source}</b>
                  <p>
                    {["Seimbang", "Kekuatan", "Daya tahan"][p.focus]} ·{" "}
                    {["Pemula", "Menengah", "Lanjut"][p.level]} ·{" "}
                    {p.days
                      .map(
                        (d) =>
                          ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"][d],
                      )
                      .join(", ")}
                  </p>
                  {Object.entries(p.custom).map(([d, list]) => (
                    <small key={d}>
                      {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"][d]} ·{" "}
                      {list.join(", ").replaceAll("_", " ")}
                    </small>
                  ))}
                  <button
                    className="white"
                    disabled={saving || status.busy}
                    onClick={async () => {
                      if (
                        !confirm(
                          "Gunakan jadwal " +
                            source.toLowerCase() +
                            " dan ganti versi lainnya?",
                        )
                      )
                        return;
                      await changeLink(
                        {
                          revision: conflict.revision,
                          saved: i ? JSON.stringify(p) : null,
                        },
                        i ? p : null,
                      );
                    }}
                  >
                    Pilih {source.toLowerCase()}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <button disabled={saving || status.busy} onClick={run}>
              <RefreshCw />
              Sinkronkan sekarang
            </button>
          )}
        </>
      )}
    </section>
  );
}

export function Focus({ coach: c }) {
  return (
    <div className="coach-focus">
      <small>
        Pelatih pribadi ·{" "}
        {c.Learned ? c.Samples + " sesi terakhir" : "Panduan gerakan"}
      </small>
      <h3>
        {c.Focus}
        {c.Learned ? " · " + c.Mean + "/100" : ""}
      </h3>
      <p>{c.Advice}</p>
      <small>
        {c.Learned
          ? "Rerata berbobot · Perubahan dari sesi pertama ke terakhir " +
            (c.Change > 0 ? "+" : "") +
            c.Change +
            " poin."
          : "Saran personal tersedia setelah 3 sesi gerakan ini memiliki rincian teknik."}
      </small>
    </div>
  );
}
const bodyKey = "formlab-body-v1";
const fields = [
  ["kg", "Berat", "kg", 600],
  ["waist", "Pinggang", "cm", 300],
  ["chest", "Dada", "cm", 300],
  ["arm", "Lengan", "cm", 150],
  ["thigh", "Paha", "cm", 200],
];
const values = (row) =>
  fields
    .filter(([k]) => row[k])
    .map(([k, name, u]) => name + " " + row[k] + " " + u)
    .join(" · ");
const label = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function BodyLog({ today, Modal }) {
  const [log, set] = useState(() => {
    try {
      return JSON.parse(vault.getItem(bodyKey) || "{}");
    } catch {
      return {};
    }
  });
  const [date, select] = useState(null),
    [error, fail] = useState(""),
    [all, expand] = useState(false);
  const dates = Object.keys(log).sort().reverse();
  async function save(next) {
    try {
      await vault.setItem(bodyKey, JSON.stringify(next));
      set(next);
      select(null);
      fail("");
    } catch {
      fail("Penyimpanan tidak tersedia. Kosongkan ruang lalu coba lagi.");
    }
  }
  const entry = log[date] || {};
  return (
    <section className="train-paper body-log">
      <h2>Ukuran tubuh</h2>
      <p>
        Catat manual pada kondisi yang serupa. Data hanya tersimpan di perangkat
        ini.
      </p>
      {fields.map(([key, name, unit]) => {
        const [a, b] = dates.filter((d) => log[d][key]);
        if (!a) return null;
        const diff = b ? Math.round((log[a][key] - log[b][key]) * 10) / 10 : 0;
        return (
          <div className="row body-line" key={key}>
            <div>
              {name}
              <small>{label(a)}</small>
            </div>
            <div>
              <b>
                {log[a][key]} {unit}
              </b>
              <small>
                {b
                  ? (diff > 0 ? "+" : "") +
                    diff +
                    " " +
                    unit +
                    " sejak " +
                    label(b)
                  : "Catatan awal"}
              </small>
            </div>
          </div>
        );
      })}
      <button className="dark full" onClick={() => select(today)}>
        <Ruler />
        Catat ukuran
      </button>
      {dates.length > 0 && (
        <details>
          <summary>Riwayat ukuran · {dates.length} hari</summary>
          {dates.slice(0, all ? dates.length : 5).map((d) => (
            <button
              className="record-link row"
              key={d}
              onClick={() => select(d)}
            >
              <div>
                {label(d)}
                <small>{values(log[d])}</small>
              </div>
              Ubah
            </button>
          ))}
          {dates.length > 5 && (
            <button onClick={() => expand(!all)}>
              {all ? "Ringkas" : "Lihat semua"}
            </button>
          )}
        </details>
      )}
      {date && (
        <Modal
          title="Catat ukuran"
          close={() => {
            select(null);
            fail("");
          }}
        >
          <label className="field">
            Tanggal
            <input
              type="date"
              max={today}
              min="1900-01-01"
              value={date}
              onChange={(e) => {
                if (
                  e.target.value &&
                  e.target.value <= today &&
                  e.target.value >= "1900-01-01"
                ) {
                  select(e.target.value);
                  fail("");
                }
              }}
            />
          </label>
          <p>
            {log[date]
              ? "Perbarui catatan untuk tanggal ini."
              : "Isi minimal satu ukuran."}{" "}
            Gunakan maksimal satu angka desimal.
          </p>
          <form
            key={date}
            onSubmit={(e) => {
              e.preventDefault();
              const row = {},
                data = new FormData(e.currentTarget);
              for (const [k, name, , max] of fields) {
                const s = data.get(k).trim().replace(",", ".");
                if (!s) continue;
                if (!/^\d+(\.\d)?$/.test(s) || +s <= 0 || +s > max)
                  return fail(name + " harus lebih dari 0 hingga " + max + ".");
                row[k] = +s;
              }
              if (!Object.keys(row).length)
                return fail("Isi minimal satu ukuran.");
              save({ ...log, [date]: row });
            }}
          >
            <div className="body-fields">
              {fields.map(([k, name, u]) => (
                <label className="field" key={k}>
                  {name} ({u})
                  <input
                    name={k}
                    inputMode="decimal"
                    defaultValue={entry[k] ?? ""}
                    maxLength={6}
                  />
                </label>
              ))}
            </div>
            {error && <p role="alert">{error}</p>}
            <button className="green full">Simpan ukuran</button>
            {log[date] && (
              <button
                type="button"
                className="white full"
                onClick={() => {
                  if (
                    confirm("Hapus catatan ukuran untuk " + label(date) + "?")
                  ) {
                    const next = { ...log };
                    delete next[date];
                    save(next);
                  }
                }}
              >
                Hapus catatan
              </button>
            )}
          </form>
        </Modal>
      )}
    </section>
  );
}
