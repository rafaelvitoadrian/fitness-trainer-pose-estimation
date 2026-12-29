let detector;
export const variants = {
  lite: "/pose.task",
  full: "/pose-full.task",
  heavy: "/pose-heavy.task",
};
export async function model(variant = "lite") {
  if (!Object.hasOwn(variants, variant)) throw Error("Model tidak dikenal.");
  // Start each video with fresh tracking state and at most one active model.
  if (detector) {
    detector.close();
    detector = null;
  }
  last = 0;
  try {
    const { FilesetResolver, PoseLandmarker } =
      await import("@mediapipe/tasks-vision");
    const wasm = await FilesetResolver.forVisionTasks("/wasm");
    detector = await PoseLandmarker.createFromOptions(wasm, {
      baseOptions: { modelAssetPath: variants[variant], delegate: "CPU" },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.5,
    });
  } catch {
    throw Error(
      "Model tidak dapat dimuat. Periksa koneksi web atau coba Lite.",
    );
  }
  return detector;
}
let last = 0;
export function scan(el, t) {
  const result = detector.detectForVideo(el, (last += 100));
  const p =
    result.landmarks[0]?.map((l) =>
      [l.x, l.y, l.visibility, l.z].map((n) => Math.round(n * 10000) / 10000),
    ) || [];
  return { t: Math.round(t * 1000) / 1000, p };
}
export async function readVideo(video, progress, cancelled, variant) {
  await model(variant);
  const frames = [];
  for (let i = 0; i / 10 < video.duration; i++) {
    if (cancelled()) throw Error("Dibatalkan");
    await new Promise((resolve, reject) => {
      let timer = setTimeout(() => {
        video.onseeked = null;
        reject(Error("Video tidak terbaca. Coba MP4 H.264."));
      }, 6000);
      video.onseeked = () => {
        clearTimeout(timer);
        resolve();
      };
      video.currentTime = i / 10;
    });
    frames.push(scan(video, i / 10));
    progress((i / 10 + 0.1) / video.duration);
  }
  return frames;
}

// Benchmark the actual camera or clip. Exclude first-run initialization and
// reset tracking after the probe so probe frames cannot become repetitions.
export async function selectModel(video, requested, cancelled) {
  if (requested !== "auto") return requested;
  await model("lite");
  const times = [];
  for (let i = 0; i < 7; i++) {
    if (cancelled()) throw Error("Dibatalkan");
    const t = performance.now();
    scan(video, 0);
    if (i > 0) times.push(performance.now() - t);
    await new Promise((resolve) => setTimeout(resolve, 8));
  }
  return window.gerakModel(JSON.stringify(times));
}
