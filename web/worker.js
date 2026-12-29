// INSTALL succeeds only if the complete offline pack was fetched. Never cache
// API requests, authorization headers, uploads or user sessions.
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        for (let i = 0; i < FILES.length; i += 6)
          await cache.addAll(
            FILES.slice(i, i + 6).map(
              (f) => new Request(f, { cache: "reload" }),
            ),
          );
      } catch (err) {
        await caches.delete(CACHE);
        throw err;
      }
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const id of await caches.keys())
        if (id.startsWith("formlab-") && id !== CACHE) await caches.delete(id);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const req = e.request,
    u = new URL(req.url);
  const file = u.pathname === "/index.html" ? "/" : u.pathname;
  if (
    req.method !== "GET" ||
    u.origin !== location.origin ||
    !FILES.includes(file) ||
    req.headers.has("Authorization")
  )
    return;
  e.respondWith(
    (async () => {
      const cached = await (await caches.open(CACHE)).match(file);
      if (!cached) return fetch(req);
      const range = req.headers.get("range");
      if (!range) return cached;
      const m = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!m) return fetch(req);
      const body = await cached.blob(),
        start = Number(m[1]),
        end = m[2] ? Math.min(Number(m[2]), body.size - 1) : body.size - 1;
      if (start > end)
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": "bytes */" + body.size },
        });
      return new Response(body.slice(start, end + 1), {
        status: 206,
        headers: {
          "Content-Type": body.type,
          "Content-Length": String(end - start + 1),
          "Accept-Ranges": "bytes",
          "Content-Range": "bytes " + start + "-" + end + "/" + body.size,
        },
      });
    })(),
  );
});
