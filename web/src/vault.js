// A non-exportable device key isolates the local journal from portable backups.
// As with any same-origin store, this assumes trusted code on this origin.
export const utf8 = new TextEncoder();
export const decode = (bytes) =>
  new TextDecoder("utf-8", { fatal: true }).decode(bytes);
export const random = (n) => crypto.getRandomValues(new Uint8Array(n));
export function database(name, version, upgrade) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = (e) =>
      upgrade(req.result, e.oldVersion, req.transaction);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
  });
}
export function transaction(db, tables, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(tables, mode);
    tx.onabort = () => reject(tx.error || Error("Penyimpanan dibatalkan."));
    try {
      const req = fn((name) => tx.objectStore(name));
      tx.oncomplete = () => resolve(req?.result);
    } catch (e) {
      tx.abort();
      reject(e);
    }
  });
}
let key, db;
const cache = new Map();
export async function seal(name, value) {
  const iv = random(12);
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf8.encode(name) },
    key,
    utf8.encode(JSON.stringify(value)),
  );
  return { iv, bytes };
}
export async function unseal(name, row) {
  if (!row?.bytes) return row;
  return JSON.parse(
    decode(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: row.iv, additionalData: utf8.encode(name) },
        key,
        row.bytes,
      ),
    ),
  );
}
const names = [
  "formlab-bench",
  "formlab-range-v1",
  "formlab-body-v1",
  "formlab-sync-v1",
  "formlab-plan-v1",
  "formlab-plan-link",
  "name",
];
const read = (name) =>
  transaction(db, ["private"], "readonly", (s) => s("private").get(name));
async function refresh(name) {
  const value = await unseal(name, await read(name));
  if (value == null) cache.delete(name);
  else cache.set(name, value);
}
let channel;
let pending = Promise.resolve();
function persist(name, value) {
  const job = pending.then(async () => {
    const row = value == null ? null : await seal(name, value);
    await transaction(db, ["private"], "readwrite", (s) =>
      row ? s("private").put(row, name) : s("private").delete(name),
    );
    channel?.postMessage(name);
  });
  pending = job.catch(async () => {
    await refresh(name);
    window.dispatchEvent(new Event("formlab-storage-error"));
  });
  return job;
}
export const vault = {
  getItem: (name) => cache.get(name) ?? null,
  setItem(name, value) {
    cache.set(name, value);
    return persist(name, value);
  },
  removeItem(name) {
    cache.delete(name);
    return persist(name, null);
  },
};
export async function initVault() {
  if (!crypto.subtle)
    throw Error("Buka melalui HTTPS atau localhost untuk melindungi data.");
  db = await database("formlab-keys", 1, (d) => d.createObjectStore("private"));
  key = await read("device");
  if (!key) {
    const candidate = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    // Concurrent first loads must converge on exactly one key.
    await transaction(db, ["private"], "readwrite", (s) => {
      const store = s("private"),
        r = store.get("device");
      r.onsuccess = () => {
        if (!r.result) store.add(candidate, "device");
      };
    });
    key = await read("device");
  }
  for (const name of names) {
    await refresh(name);
    const legacy = localStorage.getItem(name);
    if (legacy != null) {
      if (!cache.has(name)) await vault.setItem(name, legacy);
      localStorage.removeItem(name);
    }
  }
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel("formlab-changes");
    channel.onmessage = async ({ data }) => {
      if (!names.includes(data)) return;
      await refresh(data);
      window.dispatchEvent(new Event("formlab-plan"));
    };
  }
}
