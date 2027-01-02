// Exercise the actual web binary with the same landmark sequences that run
// through the Android JNI entry point in OfflineTest. Test input only.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import "./dist/wasm_exec.js";

const cases = JSON.parse(
  readFileSync(
    new URL(
      "../android/app/src/androidTest/assets/web-scores.json",
      import.meta.url,
    ),
  ),
);
const go = new Go();
const { instance } = await WebAssembly.instantiate(
  readFileSync(new URL("./dist/engine.wasm", import.meta.url)),
  go.importObject,
);
go.run(instance);
const ref = (q) => JSON.parse(gerakReference(JSON.stringify(q)));
const q = {
  Exercise: "squat",
  Rep: { Angle: 90, Arc: 75, Side: "Tubuh", Confidence: 90 },
  First: 32,
  Second: 40,
};
const saved = ref(q).Candidate;
assert.deepEqual([saved.Ready, saved.Ratio, saved.Version], [165, 0.8, 1]);
assert.match(ref({ ...q, Saved: saved }).Detail, /100%/);
assert.equal(ref({ ...q, Saved: { ...saved, Disabled: true } }).Detail, "");

assert.deepEqual(
  cases.map(({ input }) => input.exercise).sort(),
  JSON.parse(gerakRules)
    .map((r) => r.ID)
    .sort(),
);
for (const { input, count, score, grade, unit } of cases) {
  const result = JSON.parse(gerakAnalyze(JSON.stringify(input)));
  assert.ok(count > 0);
  assert.deepEqual(
    result.Reps[0].Joints.map((j) => j.Joint),
    ["Bahu", "Siku", "Pinggul", "Lutut"],
  );
  const set = result.Sets[0];
  assert.equal(set.Reliable, count);
  assert.equal(set.Score, score);
  assert.ok(set.Review > 0 && (unit === "dtk" || set.Tracks[0].Speed > 0));
  assert.equal(result.Confidence, 100, input.exercise);
  assert.ok(
    result.Reps.every(
      (r) => r.Confidence === 100 && (unit === "dtk" || r.Target > 0),
    ),
    input.exercise,
  );
  assert.deepEqual(
    [result.Reps.length, result.Score, result.Grade, result.Unit],
    [count, score, grade, unit],
    input.exercise,
  );
}
console.log("Android and web scoring fixtures checked on web:", cases.length);
const sample = JSON.parse(
  readFileSync(new URL("./src/sample.json", import.meta.url)),
);
const curl = JSON.parse(
  gerakAnalyze(
    JSON.stringify({
      exercise: "bicep_curl",
      ratio: 920 / 556,
      frames: sample,
    }),
  ),
);
assert.deepEqual(
  [curl.Reps.length, curl.Score, curl.Grade, curl.Confidence],
  [19, 91, "A", 98],
);
assert.ok(
  curl.Reps.some((r) => r.Personal && r.Target >= 36 && r.Target <= 48),
);
const set = curl.Sets[0];
assert.equal(set.Reliable, 19);
assert.equal(set.Tracks.length, 2);
assert.ok(set.Tracks.every((t) => t.Change));
assert.ok(set.Reference > 0);
assert.equal(curl.Reps[set.Review - 1].Side, curl.Reps[set.Reference - 1].Side);
const review = JSON.parse(
  gerakAnalyze(
    JSON.stringify({
      exercise: "squat",
      ratio: 920 / 556,
      frames: sample,
      coach: true,
      goal: 10,
    }),
  ),
);
assert.equal(review.Detected, "bicep_curl");
assert.equal(gerakModel("[8,10,14,70,13,14]"), "heavy");
assert.equal(gerakModel("[18,22,21,24,23,21]"), "full");
assert.equal(gerakModel("[80,40,55,66]"), "lite");
assert.ok(gerakStart("bicep_curl", 920 / 556, true, 10));
const updates = sample.map((f) => JSON.parse(gerakPush(JSON.stringify(f))));
assert.equal(updates[0].Coach.Ready, false);
assert.ok(updates.some((r) => r.Coach.Level === "set"));
assert.equal(updates.at(-1).Coach.Detected, "bicep_curl");
console.log("Calibration, set cue, recognition and model selection passed");

assert.deepEqual(
  review.Sequence.map((s) => [s.ID, s.Count, s.Grade]),
  [["bicep_curl", 19, "A"]],
);
const marks = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 0, 0],
  [0.5, 0, 1],
  [0, 0, 3],
].map(([x, y, t]) => ({ x, y, t }));
const path = JSON.parse(
  gerakPath(JSON.stringify({ marks, width: 920, ratio: 920 / 556, cm: 100 })),
);
assert.equal(path.Distance, 1);
assert.equal(path.Speed, 1 / 3);
assert.equal(path.Peak, 0.5);
const days = ["2024-03-04", "2024-03-03"];
const low = JSON.parse(
  gerakTraining(
    JSON.stringify({
      today: days[0],
      rows: days.map((day, i) => ({
        id: String(i),
        day,
        date: 2 - i,
        count: 16,
        goal: 8,
        sets: 2,
        score: 68,
        exercise: "squat",
      })),
    }),
  ),
);
assert.equal(low.Targets[0].Adjustment, "ringan");
assert.equal(low.Targets[0].Goal, 7);

const recovery = JSON.parse(
  readFileSync(
    new URL(
      "../android/app/src/androidTest/assets/recovery.json",
      import.meta.url,
    ),
  ),
);
for (const test of recovery) {
  const out = JSON.parse(gerakAnalyze(JSON.stringify(test.Input)));
  const actual = [
    out.Reps.length,
    out.Score ?? null,
    out.Grade,
    out.Detected ?? "",
    out.Sequence ?? null,
  ];
  const expected = [
    test.Count,
    test.Score,
    test.Grade,
    test.Detected,
    test.Sequence,
  ];
  assert.deepEqual(actual, expected, test.Name + " " + JSON.stringify(actual));
  if (test.Name === "return")
    assert.equal(
      out.Reps.filter((r) => r.Cue.includes("dipulihkan")).length,
      1,
    );
  console.log(
    test.Name,
    test.Input.exercise,
    actual.slice(0, 4),
    out.Sequence?.map((s) => [s.ID, s.Start, s.End]) ?? [],
  );
}
