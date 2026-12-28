let detector;
export async function model() {
  if (!detector) {
    const { FilesetResolver, PoseLandmarker } =
      await import("@mediapipe/tasks-vision");
    const wasm = await FilesetResolver.forVisionTasks("/wasm");
    detector = await PoseLandmarker.createFromOptions(wasm, {
      baseOptions: { modelAssetPath: "/pose.task", delegate: "CPU" },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.5,
    });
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
export async function readVideo(video, progress, cancelled) {
  await model();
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
