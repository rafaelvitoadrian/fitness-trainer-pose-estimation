// Run only inside Playwright. Read the persisted encrypted record, never a
// global hook or a production debug endpoint.
export async function readLocal(option) {
  const request = (r) =>
    new Promise((resolve, reject) => {
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  const db = await request(indexedDB.open("formlab-keys"));
  const get = (d, t, k) => request(d.transaction(t).objectStore(t).get(k));
  const key = await get(db, "private", "device");
  if (key.extractable) throw Error("Exportable device key");
  const open = async (name, row) =>
    JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: row.iv,
            additionalData: new TextEncoder().encode(name),
          },
          key,
          row.bytes,
        ),
      ),
    );
  try {
    if (typeof option === "string") {
      const value = await get(db, "private", option);
      return value ? JSON.parse(await open(option, value)) : null;
    }
    const d = await request(indexedDB.open("formlab-v1"));
    try {
      const keys = await request(
        d.transaction("history").objectStore("history").getAllKeys(),
      );
      if (keys.length !== option) return null;
      const entries = await Promise.all(
        keys.map(async (id) =>
          open("history:" + id, await get(d, "history", id)),
        ),
      );
      const id = entries.sort((a, b) => b.date - a.date)[0].id;
      const { ratio, frames, exercise, model, marks } = await open(
        "sessions:" + id,
        await get(d, "sessions", id),
      );
      return { ratio, frames, exercise, model, marks };
    } finally {
      d.close();
    }
  } finally {
    db.close();
  }
}
