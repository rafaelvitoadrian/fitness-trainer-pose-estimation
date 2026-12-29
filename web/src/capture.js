// Both front ends use the same Go streaming scorer and set completion rules.
export function counter(goal, sets) {
  let completed = 0,
    release = false;
  return (r, total) => {
    if (r.Unit === "dtk") {
      if (!r.Current) release = false;
      if (!release && r.Current >= goal) {
        completed++;
        release = true;
      }
    } else completed = Math.floor(total / goal);
    return {
      currentSet: Math.min(sets, completed + 1),
      done: completed >= sets,
      hint: release
        ? "Set selesai. Lepas posisi sebelum set berikutnya."
        : r.Hint,
      waiting: release,
    };
  };
}

export function captureNative(config, finish, fail) {
  const frames = [],
    step = counter(config.goal, config.sets);
  let count = 0,
    width,
    ratio;
  const id = config.id;
  const close = () => {
    delete window.formlabCapture;
  };
  window.formlabCapture = (event) => {
    if (event.id !== id) return null;
    try {
      if (event.type === "frame") {
        if (!frames.length) {
          width = event.width;
          ratio = width / event.height;
          if (!window.gerakStart(config.exercise, ratio))
            throw Error("Rasio kamera tidak didukung.");
        }
        const frame = { t: event.t, p: event.p };
        const r = JSON.parse(window.gerakPush(JSON.stringify(frame)));
        frames.push(frame);
        count += r.Reps.length;
        const reading = r.Readings[0];
        return {
          ...step(r, count),
          count,
          seconds: r.Current,
          grade: r.Grade,
          score: r.Score,
          angle: reading.Valid ? Math.round(reading.Angle) : null,
        };
      }
      close();
      if (event.type === "error") {
        fail(event.message);
        return;
      }
      if (!frames.length) {
        fail("Belum ada sampel gerakan. Coba mulai lagi.");
        return;
      }
      finish({
        id,
        exercise: config.exercise,
        kg: config.kg,
        sets: config.sets,
        goal: config.goal,
        model: config.model,
        name: "Kamera",
        frames,
        width,
        ratio,
        duration: frames.at(-1).t,
        playback: event.video ? "/recording/" + id + ".mp4" : undefined,
      });
    } catch (e) {
      close();
      fail(e.message);
      return null;
    }
  };
  try {
    window.Formlab.camera(JSON.stringify(config));
  } catch (e) {
    close();
    fail("Kamera tidak bisa dimulai.");
  }
}

export function galleryNative(variant, duration, progress) {
  const id = crypto.getRandomValues(new Uint32Array(2)).join("-");
  return new Promise((resolve, reject) => {
    const frames = [];
    window.formlabGallery = (event) => {
      if (event.id !== id) return;
      if (event.type === "frames") {
        frames.push(...event.frames);
        progress(Math.min(1, frames.length / (duration * 10)));
        return;
      }
      delete window.formlabGallery;
      if (event.type === "error" || !frames.length)
        reject(Error(event.message || "Video tidak terbaca."));
      else resolve(frames);
    };
    window.Formlab.gallery(id, variant, Math.ceil(duration * 10));
  });
}

// Use the same clock as camera frames. A single release frame is required
// even on an immediate skip so a continuous hold cannot count as two sets.
export function restClock(seconds) {
  let end = 0,
    lastSet = 1,
    skip = false,
    released = false;
  return {
    enter(now, state) {
      if (!seconds || state.done || state.currentSet <= lastSet) return;
      lastSet = state.currentSet;
      end = now + seconds;
      skip = false;
      released = false;
    },
    skip() {
      skip = true;
    },
    tick(now) {
      if (!end) return { remaining: 0, resumed: false };
      if (released && (now >= end || skip)) {
        end = 0;
        return { remaining: 0, resumed: true };
      }
      released = true;
      return { remaining: Math.max(1, Math.ceil(end - now)), resumed: false };
    },
  };
}
