import { vault } from "./vault.js";
import { RangeManager } from "./Reference";
import React, { useRef, useState } from "react";
import { backup, restore } from "./backup";
import { download } from "./core";
import { settings } from "./sync";

function Benchmarks() {
  const [rows, update] = useState(() =>
    JSON.parse(vault.getItem("formlab-bench") || "{}"),
  );
  if (!Object.keys(rows).length) return null;
  return (
    <details>
      <summary>Performa kamera</summary>
      <p>
        Sesi terakhir tiap mode di perangkat ini. Tanda — berarti data tidak
        tersedia.
      </p>
      {Object.entries(rows).map(([key, value]) => (
        <p key={key}>{value}</p>
      ))}
      <button
        onClick={async () => {
          await vault.removeItem("formlab-bench");
          update({});
        }}
      >
        Hapus ringkasan performa
      </button>
    </details>
  );
}
const root = document.documentElement;
root.dataset.theme = localStorage.getItem("theme") || "light";
const diagnostics = () => localStorage.getItem("diagnostics") === "yes";
const failures = () => Number(localStorage.getItem("failures")) || 0;
function count() {
  try {
    if (diagnostics()) localStorage.setItem("failures", String(failures() + 1));
  } catch {}
}
window.addEventListener("error", count);
window.addEventListener("unhandledrejection", count);

export function Privacy() {
  const [dark, theme] = useState(root.dataset.theme === "dark");
  const [consent, record] = useState(diagnostics);
  const [pass, password] = useState("");
  const [busy, wait] = useState(false);
  const [message, status] = useState("");
  const input = useRef(null);
  async function run(file) {
    if (file && settings()) return;
    wait(true);
    status(file ? "Memulihkan…" : "Mengenkripsi…");
    try {
      if (file) {
        const n = await restore(pass, file);
        status("Dipulihkan · " + n + " sesi baru.");
        location.reload();
      } else {
        await download(await backup(pass), "Formlab.flb");
        status("Cadangan siap. Simpan kata sandi secara terpisah.");
      }
      password("");
    } catch (e) {
      status(
        file ? "Periksa kata sandi, berkas dan ruang penyimpanan." : e.message,
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="privacy">
      <Benchmarks />
      <RangeManager rules={JSON.parse(window.gerakRules)} />
      <label>
        Mode gelap
        <input
          type="checkbox"
          role="switch"
          checked={dark}
          onChange={(e) => {
            const value = e.target.checked;
            theme(value);
            root.dataset.theme = value ? "dark" : "light";
            localStorage.setItem("theme", root.dataset.theme);
          }}
        />
      </label>
      <h3>Cadangan terenkripsi</h3>
      <p>
        Pindahkan sesi, program dan ukuran tubuh ke Android atau web. Tanpa
        video dan kunci server. Maksimal 16 MiB per cadangan.
      </p>
      <label className="field">
        Kata sandi · minimal 12 karakter
        <input
          type="password"
          autoComplete="off"
          maxLength={128}
          value={pass}
          onChange={(e) => password(e.target.value)}
        />
      </label>
      <small>
        Simpan kata sandi sendiri. Data yang sudah ada tetap dipertahankan.
      </small>
      <button
        className="dark full"
        disabled={busy || pass.length < 12}
        onClick={() => run()}
      >
        Buat cadangan
      </button>
      <button
        className="white full"
        disabled={busy || pass.length < 12 || !!settings()}
        onClick={() => input.current.click()}
      >
        Pulihkan cadangan
      </button>
      <input
        hidden
        type="file"
        accept=".flb,application/octet-stream"
        ref={input}
        onChange={(e) => {
          const file = e.target.files[0];
          e.target.value = "";
          if (file) run(file);
        }}
      />
      {settings() && (
        <small>Putuskan sinkronisasi sebelum memulihkan data.</small>
      )}
      <p role="status">{message}</p>
      <label>
        Catat kegagalan aplikasi
        <input
          type="checkbox"
          role="switch"
          checked={consent}
          onChange={(e) => {
            record(e.target.checked);
            if (!e.target.checked) localStorage.removeItem("failures");
            localStorage.setItem(
              "diagnostics",
              e.target.checked ? "yes" : "no",
            );
          }}
        />
      </label>
      <small>
        Hanya jumlah kegagalan di perangkat. Matikan untuk menghapusnya.
      </small>
      {consent && (
        <button
          className="white full"
          onClick={() =>
            download(
              new Blob(
                [JSON.stringify({ platform: "web", failures: failures() })],
                { type: "application/json" },
              ),
              "Formlab-diagnostik.json",
            )
          }
        >
          Ekspor laporan · {failures()}
        </button>
      )}
      <details>
        <summary>Privasi dan data</summary>
        <p>
          Untuk menghapus sesi tersinkron, hapus saat terhubung dan tunggu
          sinkronisasi selesai. Penanda penghapusan tetap di server. Minta
          pengelola server membersihkan cadangan.
        </p>
        <a
          href="https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/blob/v1.16.0/release/Privacy.md"
          target="_blank"
          rel="noopener noreferrer"
        >
          Kebijakan privasi di GitHub
        </a>
        <p>
          Kamera diproses di perangkat. Rekaman sementara hilang saat halaman
          ditutup. Riwayat dan ukuran tersimpan terenkripsi. Hapus melalui
          Riwayat atau Progres. Saat disambungkan, koordinat pose dan data sesi
          dikirim ke server pribadi. Jadwal perlu izin terpisah. Ukuran tubuh
          tetap lokal. Berkas ekspor biasa tidak terenkripsi. Putuskan
          sinkronisasi di Riwayat. Salinan server dan cadangan perlu dihapus
          terpisah melalui pengelola server.
        </p>
        <p>
          Gambar dan video diproses di perangkat. MediaPipe dapat mengirim
          metrik penggunaan dan performa ke Google untuk mengukur dan
          meningkatkan layanan. Google tidak menerima gambar atau video melalui
          MediaPipe. Anda dapat membatalkan dan tetap memakai fitur tanpa
          analisis kamera atau video.{" "}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noreferrer"
          >
            Kebijakan Google
          </a>
        </p>
        <p>
          Formlab bukan perangkat medis dan tidak mendiagnosis, mengobati,
          menyembuhkan atau mencegah penyakit. Untuk saran medis, hubungi tenaga
          kesehatan.
        </p>
      </details>
    </section>
  );
}
