import test from "node:test";
import assert from "node:assert/strict";
import { speed, pos, degree } from "./src/core.js";
test("perpindahan yang dikalibrasi pada bidang gambar", () => {
  const points = [
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: 0, t: 1 },
    { x: 1, y: 0, t: 3 },
  ];
  assert.equal(speed(points, 1000, 500, 100), 1);
  assert.equal(speed(points.slice(0, 3), 1000, 500, 100), null);
  points[3].t = 1;
  assert.equal(speed(points, 1000, 500, 100), null);
});
test("cari sampel berdasarkan waktu dan abaikan sudut hilang", () => {
  assert.equal(pos([{ t: 0 }, { t: 0.22 }, { t: 0.62 }], 0.45), 1);
  assert.equal(degree(-1), "—");
  assert.equal(degree(0), "0°");
});

import { counter, captureNative, galleryNative } from "./src/capture.js";
test("Target lintas set dan jeda untuk latihan tahan", () => {
  const reps = counter(3, 2);
  assert.equal(reps({ Unit: "rep" }, 4).currentSet, 2);
  assert.equal(reps({ Unit: "rep" }, 6).done, true);
  const hold = counter(20, 2);
  const update = (Current) => hold({ Unit: "dtk", Current }, Current);
  assert.equal(update(20).waiting, true);
  assert.equal(update(41).done, false);
  assert.equal(update(0).waiting, false);
  assert.equal(update(20).done, true);
});
test("CameraX dan galeri mengirim data pose ke Studio", async () => {
  const cfg = {
    id: "1-2-3-4",
    exercise: "squat",
    model: "heavy",
    kg: 20,
    goal: 1,
    sets: 1,
  };
  let session;
  global.window = {
    Formlab: {
      camera: (json) => assert.deepEqual(JSON.parse(json), cfg),
      gallery: (id, model, size) => {
        assert.equal(model, "full");
        assert.equal(size, 2);
        window.formlabGallery({
          id,
          type: "frames",
          frames: [
            { t: 0, p: [] },
            { t: 0.1, p: [] },
          ],
        });
        window.formlabGallery({ id, type: "end" });
      },
    },
    gerakStart: (id, ratio) => id === "squat" && ratio === 0.5,
    gerakPush: () =>
      JSON.stringify({
        Readings: [{ Valid: true, Angle: 105 }],
        Reps: [{}],
        Unit: "rep",
        Score: 88,
        Grade: "B+",
      }),
  };
  try {
    captureNative(cfg, (s) => (session = s), assert.fail);
    assert.equal(window.formlabCapture({ type: "frame", id: "other" }), null);
    const feedback = window.formlabCapture({
      type: "frame",
      id: cfg.id,
      t: 0,
      p: [],
      width: 360,
      height: 720,
    });
    assert.equal(feedback.done, true);
    assert.equal(feedback.angle, 105);
    window.formlabCapture({ id: cfg.id, type: "end", video: true });
    assert.equal(session.model, "heavy");
    assert.equal(session.playback, "/recording/1-2-3-4.mp4");
    assert.equal(session.frames.length, 1);
    assert.equal((await galleryNative("full", 0.2, () => {})).length, 2);
  } finally {
    delete global.window;
  }
});

import { restClock } from "./src/capture.js";
test("Jeda antarset, lewati, dan set terakhir", () => {
  const clock = restClock(15);
  clock.enter(1, { currentSet: 2 });
  assert.equal(clock.tick(1.1).remaining, 15);
  assert.equal(clock.tick(15.5).remaining, 1);
  assert.ok(clock.tick(16).resumed);
  assert.equal(clock.tick(16.1).resumed, false);
  clock.enter(19, { currentSet: 3 });
  clock.skip();
  assert.ok(clock.tick(19.1).remaining > 0);
  assert.ok(clock.tick(19.2).resumed);
  clock.enter(25, { currentSet: 4, done: true });
  assert.equal(clock.tick(26).remaining, 0);
});

import { cameraLimit } from "./src/coach.js";
test("batas kamera adaptif memasukkan durasi jeda", () => {
  assert.equal(cameraLimit(1, 10, false, 15), 180);
  assert.equal(cameraLimit(3, 12, false, 30), 300);
  assert.equal(cameraLimit(3, 45, true, 30), 240);
  assert.equal(cameraLimit(10, 150, false, 60), 600);
});

import { checkLabel, pairLabels } from "./coach-labels.mjs";
test("dua pelatih, urutan video bebas, kecocokan dan privasi", () => {
  const a = {
    video: "contoh-a.mp4",
    consent: true,
    coach: "P01",
    exercise: "squat",
    angle: "samping",
    count: 2,
    ends: [2, 4],
    score: 88,
  };
  const b = { ...a, video: "contoh-b.mp4", count: 0, ends: [], score: null };
  const other = [
    { ...b, coach: "P02" },
    { ...a, coach: "P02", score: 80, ends: [2.5, 4.5] },
  ];
  const { matched, groups } = pairLabels([a, b], other);
  assert.equal(matched[0].score, 80);
  assert.equal(groups.samping.squat.ScoreMAE, 8);
  assert.equal(groups.samping.squat.EndMAE, 0.5);
  assert.ok(
    !JSON.stringify(groups).includes("P01") &&
      !JSON.stringify(groups).includes(".mp4"),
  );
  for (const data of [
    { consent: false },
    { ends: [2, 1] },
    { score: null },
    { count: 1 },
    { ends: [1, 602] },
  ])
    assert.throws(() => checkLabel({ ...a, ...data }));
  for (const data of [
    { coach: "P01" },
    { exercise: "plank" },
    { video: b.video },
    { angle: "depan" },
  ])
    assert.throws(() =>
      pairLabels([a, b], [other[0], { ...other[1], ...data }]),
    );
});
