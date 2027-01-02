// No cloud speech synthesis or microphone. Unlock audio on the user's tap.
export function speaker(enabled) {
  let audio,
    next = 0,
    pending = false,
    last = "",
    repeat = 0;
  try {
    if (enabled) {
      audio = new AudioContext();
      audio.resume().catch(() => {});
    }
  } catch {}
  return {
    async cue(id) {
      const now = performance.now();
      if (
        !audio ||
        !id ||
        pending ||
        now < next ||
        (last === id && now < repeat)
      )
        return;
      pending = true;
      try {
        const data = await fetch("/coach/" + id + ".wav").then((r) =>
          r.arrayBuffer(),
        );
        const buffer = await audio.decodeAudioData(data);
        if (audio.state === "closed") return;
        const node = audio.createBufferSource();
        node.buffer = buffer;
        node.connect(audio.destination);
        node.start();
        next = performance.now() + Math.max(3000, buffer.duration * 1000 + 400);
        last = id;
        repeat = next + 6500;
      } catch {
      } finally {
        pending = false;
      }
    },
    close() {
      audio?.close().catch(() => {});
    },
  };
}

export function meter() {
  let start = performance.now(),
    n = 0,
    latency = 0,
    summary = "",
    battery;
  navigator
    .getBattery?.()
    .then((b) => (battery = b))
    .catch(() => {});
  const samples = { Latency: [], ActiveMS: 0, Intervals: 0 };
  let prev, initial;
  function measure(ms) {
    if (ms === null) {
      prev = undefined;
      start = performance.now();
      latency = n = 0;
      return "";
    }
    const now = performance.now();
    if (prev != null) {
      samples.ActiveMS += now - prev;
      samples.Intervals++;
    }
    prev = now;
    if (battery && initial == null) initial = Math.round(battery.level * 100);
    samples.Latency.push(ms);
    n++;
    latency += ms;
    const elapsed = performance.now() - start;
    if (elapsed > 1200) {
      const parts = [
        ((n * 1000) / elapsed).toFixed(1) + " FPS",
        Math.round(latency / n) + " ms",
      ];
      if (performance.memory)
        parts.push(
          "JS " +
            Math.round(performance.memory.usedJSHeapSize / 1048576) +
            " MB",
        );
      if (battery)
        parts.push("Baterai " + Math.round(battery.level * 100) + "%");
      summary = parts.join(" · ");
      start = performance.now();
      latency = 0;
      n = 0;
    }
    return summary;
  }
  measure.summary = (requested, actual, w, h) => {
    const heap = performance.memory?.usedJSHeapSize;
    const bat =
      initial == null
        ? "—"
        : initial + "% → " + Math.round(battery.level * 100) + "%";
    const browser =
      navigator.userAgent.match(/(?:Chrome|Firefox|Version)\/[0-9.]+/)?.[0] ||
      "Web";
    return [
      requested === actual ? actual : "auto → " + actual,
      browser,
      "CPU WASM",
      w + "×" + h,
      window.gerakBenchmark(JSON.stringify(samples)),
      "Heap JS akhir " + (heap ? Math.round(heap / 1048576) + " MiB" : "—"),
      "Baterai " + bat,
      "Suhu —",
    ].join(" · ");
  };
  return measure;
}

export function cameraLimit(sets, goal, hold, rest) {
  const budget = sets * (goal * (hold ? 1 : 4) + 15) + (sets - 1) * rest;
  return Math.min(10, Math.max(3, Math.ceil(budget / 60))) * 60;
}
