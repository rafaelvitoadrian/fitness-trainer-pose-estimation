import React, { useEffect, useRef, useState } from "react";

const W = 192,
  H = 144;
export function grid(rgba, marker) {
  const out = new Uint8Array(W * H);
  for (let i = 0; i < out.length; i++) {
    const r = rgba[i * 4],
      g = rgba[i * 4 + 1],
      b = rgba[i * 4 + 2];
    out[i] = marker
      ? Number(Math.min(r, b) > Math.max(110, g + 55))
      : (r + 2 * g + b) >> 2;
  }
  return out;
}
function waitFor(v, event, signal) {
  return new Promise((resolve, reject) => {
    const clear = () => {
      clearTimeout(id);
      v.removeEventListener(event, done);
      v.removeEventListener("error", fail);
      signal.removeEventListener("abort", fail);
    };
    const done = () => {
      clear();
      resolve();
    };
    const fail = () => {
      clear();
      reject(new Error("Video tidak dapat dibaca."));
    };
    const id = setTimeout(fail, 5000);
    signal.addEventListener("abort", fail, { once: true });
    v.addEventListener(event, done);
    v.addEventListener("error", fail);
  });
}
export async function trackVideo(src, marks, start, duration, signal) {
  const v = document.createElement("video");
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const marker = marks.length === 2;
  const seed = marks.at(-1);
  const result = [];
  async function read(t) {
    signal.throwIfAborted();
    const wait = waitFor(v, "seeked", signal);
    v.currentTime = t;
    await wait;
    ctx.drawImage(v, 0, 0, W, H);
    return grid(ctx.getImageData(0, 0, W, H).data, marker);
  }
  try {
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    const ready = waitFor(v, "loadedmetadata", signal);
    v.src = src;
    await ready;
    const ref = marker ? new Uint8Array() : await read(start);
    for (let i = marker ? 0 : 1; result.length + marks.length < 34; i++) {
      const t = start + i / 10;
      if (t >= Math.min(duration, v.duration)) break;
      const last = result.at(-1) || seed;
      const packet = new Uint8Array(5 + ref.length + W * H);
      packet.set([
        marker ? (i === 0 ? 0 : 1) : 2,
        seed.x * W,
        seed.y * H,
        last.x * W,
        last.y * H,
      ]);
      packet.set(ref, 5);
      packet.set(await read(t), 5 + ref.length);
      const hit = JSON.parse(window.gerakTrack(packet));
      if (!hit.Found) break;
      result.push({ x: hit.X, y: hit.Y, t });
    }
    return result;
  } finally {
    v.removeAttribute("src");
    v.load();
  }
}
export function BarTracker({ src, marks, t, duration, onResult, pause }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const current = useRef();
  useEffect(() => {
    setBusy(false);
    return () => current.current?.abort();
  }, [marks, src]);
  if (marks.length < 2 || marks.length >= 34) return null;
  if (!src) return <p>Buka video asli untuk melacak barbel.</p>;
  const marker = marks.length === 2;
  async function run() {
    if (busy) {
      current.current?.abort();
      setBusy(false);
      return;
    }
    pause();
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const points = await trackVideo(
        src,
        marks,
        marker ? t : marks.at(-1).t,
        duration,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (points.length) onResult([...marks, ...points]);
      setMessage(
        points.length
          ? "Periksa jejak dan urungkan titik yang keliru."
          : "Jejak tidak jelas. Pilih titik lain atau lanjutkan manual.",
      );
    } catch {
      if (!controller.signal.aborted)
        setMessage("Video gagal dibaca. Lanjutkan manual.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <div>
      <p>
        {marker
          ? "Gunakan satu penanda magenta pada ujung barbel atau ketuk titik bertekstur untuk mengikutinya."
          : "Lacak otomatis hingga 32 titik dari posisi terakhir."}
      </p>
      <button className="white" onClick={run}>
        {busy
          ? "Batalkan pelacakan"
          : marker
            ? "Lacak penanda magenta"
            : "Lacak dari titik terakhir"}
      </button>
      <p role="status">{message}</p>
    </div>
  );
}
