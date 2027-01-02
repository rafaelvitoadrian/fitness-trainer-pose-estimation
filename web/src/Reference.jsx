import React, { useState, useEffect } from "react";
import { vault } from "./vault.js";
const key = "formlab-range-v1";
const read = () => JSON.parse(vault.getItem(key) || "{}");
function useReferences() {
  const [rows, set] = useState(read),
    [message, say] = useState("");
  useEffect(() => {
    const refresh = () => set(read());
    window.addEventListener("formlab-plan", refresh);
    return () => window.removeEventListener("formlab-plan", refresh);
  }, []);
  async function update(id, row) {
    const next = read();
    if (row) next[id] = row;
    else delete next[id];
    try {
      if (Object.keys(next).length)
        await vault.setItem(key, JSON.stringify(next));
      else await vault.removeItem(key);
      set(next);
      say(row ? "Acuan diperbarui." : "Acuan dihapus.");
      window.dispatchEvent(new Event("formlab-plan"));
    } catch {
      say("Tidak dapat menyimpan. Periksa ruang perangkat.");
    }
  }
  return { rows, update, message };
}
export function RangeManager({ rules }) {
  const { rows, update, message } = useReferences();
  if (!Object.keys(rows).length && !message) return null;
  return (
    <details>
      <summary>Kelola acuan pribadi</summary>
      {Object.entries(rows).map(([id, r]) => (
        <div key={id}>
          <p>
            {rules?.find((x) => x.ID === r.Exercise)?.Name ||
              r.Exercise.replaceAll("_", " ")}{" "}
            · {r.Side}
          </p>
          <button
            type="button"
            onClick={() => update(id, { ...r, Disabled: !r.Disabled })}
          >
            {r.Disabled ? "Aktifkan" : "Nonaktifkan"}
          </button>
          <button type="button" onClick={() => update(id, null)}>
            Hapus acuan
          </button>
        </div>
      ))}
      <p role="status">{message}</p>
    </details>
  );
}
export function Reference({ exercise, rep, held, example }) {
  const { rows, update, message } = useReferences();
  const id = exercise + "-" + rep.Side,
    saved = rows[id];
  const [lengths, edit] = useState(["", ""]);
  const [First, Second] = lengths.map((x) =>
    x === ""
      ? 0
      : Number.isFinite(Number(x.replace(",", "."))) &&
          Number(x.replace(",", ".")) > 0
        ? Number(x.replace(",", "."))
        : -1,
  );
  const result = JSON.parse(
    window.gerakReference(
      JSON.stringify({
        Exercise: exercise,
        Rep: rep,
        Saved: saved,
        First,
        Second,
      }),
    ),
  );
  return (
    <details className="personal-range">
      <summary>Acuan pribadi · {rep.Side}</summary>
      <p>Versi 1 · Perbandingan lokal. Skor, grade dan riwayat tetap sama.</p>
      {example ? (
        <p>Gunakan sesi Anda sendiri untuk menyimpan acuan.</p>
      ) : (
        <>
          {saved && (
            <>
              <strong>{saved.Disabled ? "Nonaktif" : "Acuan tersimpan"}</strong>
              <p>{result.Summary}</p>
              {result.Detail && <p>{result.Detail}</p>}
              <button
                onClick={() =>
                  update(id, { ...saved, Disabled: !saved.Disabled })
                }
              >
                {saved.Disabled ? "Aktifkan" : "Nonaktifkan"}
              </button>
              <button onClick={() => update(id, null)}>Hapus acuan</button>
            </>
          )}
          <p>
            Pilih {held ? "detik tahan" : "repetisi"} yang nyaman. Gunakan sudut
            kamera yang sama. Jangan memaksakan gerakan.
          </p>
          {!held && (
            <>
              <p>
                Opsional · Isi kedua panjang untuk membandingkan jarak relatif.
                Hanya rasionya disimpan.
              </p>
              {result.Labels.map((label, i) => (
                <label key={label}>
                  {label} (cm)
                  <input
                    inputMode="decimal"
                    maxLength="6"
                    value={lengths[i]}
                    onChange={(e) =>
                      edit(
                        lengths.map((v, j) => (i === j ? e.target.value : v)),
                      )
                    }
                  />
                </label>
              ))}
            </>
          )}
          <p>{result.Error || result.Preview}</p>
          <button
            className="green"
            disabled={!result.Candidate}
            onClick={() => update(id, result.Candidate)}
          >
            {saved ? "Ganti acuan" : "Simpan acuan"}
          </button>
          <p role="status">{message}</p>
        </>
      )}
    </details>
  );
}
