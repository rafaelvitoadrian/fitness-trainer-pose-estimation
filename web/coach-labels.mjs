// Match the same local clips, independently of the order in which coaches
// reviewed them. Never emit file names or coach codes in aggregate results.
import assert from "node:assert/strict";

export function checkLabel(row) {
  assert.ok(
    row.consent === true &&
      typeof row.coach === "string" &&
      row.coach.trim() &&
      typeof row.angle === "string" &&
      row.angle.trim() &&
      typeof row.exercise === "string" &&
      /^[a-z_]+$/.test(row.exercise) &&
      typeof row.video === "string" &&
      row.video.trim() &&
      Number.isInteger(row.count) &&
      row.count >= 0 &&
      row.count <= 13200 &&
      Array.isArray(row.ends) &&
      row.ends.length === row.count &&
      row.ends.every(
        (t, i, a) =>
          Number.isFinite(t) && t >= 0 && t <= 601 && (!i || t >= a[i - 1]),
      ) &&
      (row.count === 0
        ? row.score === null
        : Number.isFinite(row.score) && row.score >= 0 && row.score <= 100),
    "Periksa persetujuan, penilai, latihan, sudut, jumlah, urutan waktu, dan skor.",
  );
}

export function pairLabels(rows, second) {
  assert.ok(
    Array.isArray(second) && rows.length > 0 && rows.length === second.length,
    "Jumlah klip berbeda.",
  );
  const byFile = new Map();
  for (const row of second) {
    checkLabel(row);
    assert.ok(!byFile.has(row.video), "Klip penilai kedua berulang.");
    byFile.set(row.video, row);
  }
  const groups = Object.create(null);
  const matched = rows.map((a) => {
    checkLabel(a);
    const b = byFile.get(a.video);
    assert.ok(
      b &&
        a.exercise === b.exercise &&
        a.angle === b.angle &&
        a.coach.trim().toLowerCase() !== b.coach.trim().toLowerCase(),
      "Cocokkan klip, sudut, dan latihan. Gunakan dua penilai berbeda.",
    );
    byFile.delete(a.video);
    const bucket = (groups[a.angle] ??= Object.create(null));
    const g = (bucket[a.exercise] ??= {
      clips: 0,
      exact: 0,
      countError: 0,
      scores: 0,
      scoreError: 0,
      events: 0,
      timeError: 0,
    });
    g.clips++;
    g.countError += Math.abs(a.count - b.count);
    if (a.count === b.count) {
      g.exact++;
      g.events += a.count;
      a.ends.forEach((end, i) => (g.timeError += Math.abs(end - b.ends[i])));
    }
    if (a.score != null && b.score != null) {
      g.scores++;
      g.scoreError += Math.abs(a.score - b.score);
    }
    return b;
  });
  for (const bucket of Object.values(groups))
    for (const [exercise, g] of Object.entries(bucket)) {
      bucket[exercise] = {
        Clips: g.clips,
        CountMAE: g.countError / g.clips,
        ExactFraction: g.exact / g.clips,
        ScorePairs: g.scores,
        ScoreMAE: g.scores ? g.scoreError / g.scores : null,
        MatchedCountEvents: g.events,
        EndMAE: g.events ? g.timeError / g.events : null,
      };
    }
  return { matched, groups };
}
