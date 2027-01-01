// Preserve license texts for the production JS distribution.
import fs from "node:fs";
let pkgs = JSON.parse(fs.readFileSync("package-lock.json")).packages;
let parts = [
  fs.readFileSync("../LICENSE", "utf8"),
  fs.readFileSync("AFFECT-LICENSE", "utf8"),
  fs.readFileSync(process.env.GOROOT + "/LICENSE", "utf8"),
];
for (const [path, meta] of Object.entries(pkgs)) {
  if (!path || !fs.existsSync(path) || meta.dev) continue;
  const file = fs
    .readdirSync(path)
    .find((f) => /^licen[sc]e(\.txt|\.md)?$/i.test(f));
  parts.push(
    path +
      " " +
      meta.version +
      " " +
      meta.license +
      "\n" +
      (file ? fs.readFileSync(path + "/" + file, "utf8") : meta.resolved),
  );
}
parts.push(
  "MediaPipe Pose Landmarker Lite: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  "MediaPipe Pose Landmarker Full: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
  "MediaPipe Pose Landmarker Heavy: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task",
);
fs.writeFileSync("dist/NOTICE.txt", parts.join("\n\n"));
