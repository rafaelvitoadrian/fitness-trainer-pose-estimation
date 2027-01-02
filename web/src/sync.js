import { vault } from "./vault.js";
import { syncProgram, setLink } from "./program";
import { store } from "./core";

const configKey = "formlab-sync-v1";
const idPattern = /^\d{1,10}(-\d{1,10}){3}$/;
export const settings = () => JSON.parse(vault.getItem(configKey) || "null");
export const android =
  location.origin === "https://appassets.androidplatform.net";

export function connection(server, key) {
  let url;
  try {
    url = new URL(server);
  } catch {
    throw Error("Masukkan alamat HTTPS server Formlab.");
  }
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    (android
      ? url.protocol !== "https:"
      : url.origin !== location.origin ||
        (url.protocol !== "https:" &&
          !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
  ) {
    throw Error("Gunakan alamat HTTPS utama Formlab tanpa jalur tambahan.");
  }
  if (key.trim().length < 32) throw Error("Kunci pribadi minimal 32 karakter.");
  return { server: url.origin, key: key.trim() };
}

// Only pose data and workout settings cross the network. Never include media,
// local filenames, the display name, or cached scores in an outgoing request.
export function payload({
  id,
  updated,
  date,
  exercise,
  model,
  frames,
  width,
  ratio,
  duration,
  sets,
  goal,
  kg,
  marks,
  cm,
}) {
  return {
    id,
    updated: updated || date,
    date,
    exercise,
    model,
    frames,
    width,
    ratio,
    duration,
    sets,
    goal,
    kg,
    marks,
    cm,
  };
}

async function request(cfg, signal, suffix = "", method = "GET", data, base) {
  const abort = new AbortController();
  const stop = () => abort.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", stop);
  const timer = setTimeout(stop, 30000);
  try {
    const response = await fetch(cfg.server + "/api/sessions" + suffix, {
      method,
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      headers: {
        Authorization: "Bearer " + cfg.key,
        ...(base == null ? {} : { "X-Formlab-Base": String(base) }),
        ...(data ? { "Content-Type": "application/json" } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
      signal: abort.signal,
    });
    if (response.status === 401) throw Error("Kunci pribadi ditolak.");
    if (response.status === 503)
      throw Error("Sinkronisasi belum aktif di server.");
    if (response.status === 409 && base != null)
      throw Error(
        "Sesi berubah (409). Buat cadangan lokal sebelum menyinkronkan ulang.",
      );
    if (response.status === 400 && data?.marks?.length > 4)
      throw Error(
        "Penanda ditolak (400). Simpan cadangan lokal, perbarui server lalu sinkronkan ulang.",
      );
    if (!response.ok)
      throw Error("Sinkronisasi gagal (" + response.status + "). Coba lagi.");
    return method === "GET" ? await response.json() : null;
  } catch (e) {
    if (e instanceof TypeError || e.name === "AbortError")
      throw Error("Server tidak terhubung. Coba lagi saat online.");
    throw e;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

async function reconcile(cfg, signal, connected) {
  const remote = await request(cfg, signal);
  if (!remote || typeof remote !== "object" || Array.isArray(remote))
    throw Error("Respons server tidak valid.");
  for (const [id, rev] of Object.entries(remote)) {
    if (
      !idPattern.test(id) ||
      rev?.id !== id ||
      !Number.isSafeInteger(rev.updated) ||
      rev.updated < 0 ||
      rev.updated > 8640000000000000 ||
      (!rev.deleted && !rev.updated) ||
      (rev.deleted !== undefined && typeof rev.deleted !== "boolean")
    )
      throw Error("Indeks sesi tidak valid.");
  }
  signal.throwIfAborted();
  if (JSON.stringify(cfg) !== vault.getItem(configKey))
    await vault.setItem(configKey, JSON.stringify(cfg));
  signal.throwIfAborted();
  connected();
  const local = new Map(
    (await store("getAll")).filter((s) => !s.example).map((s) => [s.id, s]),
  );
  let failed;
  for (const id of new Set([...local.keys(), ...Object.keys(remote)])) {
    signal.throwIfAborted();
    const here = local.get(id),
      there = remote[id];
    try {
      if (there?.deleted) {
        if (here && !here.deleted)
          await store("merge", id, { id, deleted: true });
      } else if (here?.deleted) {
        await request(cfg, signal, "/" + id, "DELETE");
      } else if (!there || (here?.updated || here?.date) > there.updated) {
        const session = await store("get", id);
        if (session && !session.deleted)
          await request(
            cfg,
            signal,
            "/" + id,
            "PUT",
            payload(session),
            there?.updated ?? 0,
          );
      } else if (!here || (here.updated || here.date) < there.updated) {
        const s = payload(await request(cfg, signal, "/" + id));
        if (
          s.id !== id ||
          !Number.isSafeInteger(s.date) ||
          !Number.isSafeInteger(s.updated) ||
          s.updated !== there.updated ||
          s.date <= 0 ||
          s.date > s.updated ||
          s.duration < 0 ||
          s.duration > 601 ||
          !s.frames?.length ||
          !Array.isArray(s.frames) ||
          !s.width ||
          !Number.isFinite(s.duration) ||
          (s.marks &&
            (!Array.isArray(s.marks) ||
              s.marks.length > 34 ||
              !s.marks.every(
                (m) => m && [m.x, m.y, m.t].every(Number.isFinite),
              )))
        )
          throw Error("Data sesi tidak valid.");

        signal.throwIfAborted();
        await store("merge", id, { ...s, name: "Sesi tersinkron" });
      }
    } catch (e) {
      if (
        e.message.includes("(400)") ||
        e.message.includes("(409)") ||
        e.message.includes("(404)")
      )
        failed = e;
      else throw e;
    }
  }
  if (failed) throw failed;
  await syncProgram((...args) => request(cfg, signal, ...args), signal);
}

export function startSync(refresh, status) {
  let controller,
    rerun = false;
  async function run(cfg = settings()) {
    if (!cfg) return;
    if (controller) {
      rerun = true;
      return;
    }
    const current = (controller = new AbortController());
    const signal = current.signal;
    status({ busy: true, text: "Menyinkronkan…" });
    try {
      await reconcile(cfg, signal, () =>
        status({ busy: true, text: "Memperbarui riwayat…" }),
      );
      if (!signal.aborted)
        status({
          text:
            "Tersinkron · " +
            new Date().toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
            }),
        });
    } catch (e) {
      if (!signal.aborted) status({ error: true, text: e.message });
    } finally {
      if (controller === current) {
        controller = null;
        refresh();
        if (rerun) {
          rerun = false;
          run();
        }
      }
    }
  }
  function cancel() {
    controller?.abort();
    controller = null;
    rerun = false;
  }
  const wake = () => {
    if (!document.hidden) run();
  };
  const timer = setInterval(wake, 60000);
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  run();
  return {
    run,
    disconnect() {
      cancel();
      vault.removeItem(configKey);
      setLink(null);
      status({});
    },
    dispose() {
      cancel();
      clearInterval(timer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    },
  };
}
