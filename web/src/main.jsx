import { Reference } from "./Reference";
import { BarTracker } from "./BarTracker";
import { SetAnalysis } from "./SetAnalysis";
import { vault } from "./vault.js";
import { cameraLimit } from "./coach";
import React, {
  useEffect,
  useState,
  useMemo,
  useRef,
  Suspense,
  lazy,
} from "react";
import { createRoot } from "react-dom/client";
import { motion, AnimatePresence } from "motion/react";
import {
  CalendarDays,
  Activity,
  Video,
  Upload,
  ArrowUpRight,
  ChartSpline,
  ChevronRight,
  ChevronDown,
  Play,
  Pause,
  Maximize2,
  ScanLine,
  PersonStanding,
  Layers,
  History,
  X,
  Cloud,
  Download,
  Timer,
  Dumbbell,
  Bookmark,
  SwitchCamera,
  FileText,
  RotateCcw,
  Square,
  Scan,
  CircleHelp,
} from "lucide-react";
import { Training } from "./Training";
import { Journal, SyncForm } from "./Journal";
import { startSync } from "./sync";
import { NumberInput } from "./NumberInput";
import { time, degree, boot, analyze, pos, store, csv, download } from "./core";
import { createOverlay, gif, paint } from "./overlay";
import { restClock, counter, captureNative, galleryNative } from "./capture";
import { speaker, meter } from "./coach";
import { model, scan, readVideo, variants, selectModel } from "./tracker";
import { Ring, Graph, Saved } from "./widgets";
import sample from "./sample.json";
import "./style.css";
import "./training.css";
import "./theme.css";
import { Privacy } from "./Privacy";
const Visual = lazy(() => import("./visual"));
const uid = () => crypto.getRandomValues(new Uint32Array(4)).join("-");
const initial = {
  id: "sample",
  name: "Bicep Curl",
  exercise: "bicep_curl",
  frames: sample,
  duration: 39.52,
  ratio: 920 / 556,
  width: 920,
  example: true,
};
const fmt = (n) => n.toFixed(1).replace(".", ",");
const root = createRoot(document.getElementById("root"));
const quality = {
  perfect: "Sangat baik",
  good: "Baik",
  assisted: "Indikasi ayunan",
  review: "Perlu ditinjau",
};
function groups(rows, label) {
  const counts = new Map();
  for (const row of rows) {
    const name = label(row);
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts];
}
function AnalysisConsent({ children, onStart }) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <button className="green full" onClick={() => setAsk(true)}>
        {children}
      </button>
      {ask && (
        <Modal title="Sebelum analisis" close={() => setAsk(false)}>
          <p>
            Gambar dan video diproses di perangkat. MediaPipe dapat mengirim
            metrik penggunaan dan performa ke Google untuk mengukur dan
            meningkatkan layanan. Google tidak menerima gambar atau video
            melalui MediaPipe. Anda dapat membatalkan dan tetap memakai fitur
            tanpa analisis kamera atau video.
          </p>
          <button
            className="green full"
            onClick={() => {
              setAsk(false);
              onStart();
            }}
          >
            Setuju dan lanjut
          </button>
          <button className="full" onClick={() => setAsk(false)}>
            Batal
          </button>
        </Modal>
      )}
    </>
  );
}
function Modal({ title, close, children }) {
  const ref = useRef();
  const reduced =
    !!window.Formlab ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    ref.current.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 8 }}
        transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
        animate={{ opacity: 1, y: 0 }}
        className="inner"
      >
        <div className="row">
          <h2>{title}</h2>
          <button className="icon" aria-label="Tutup" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </motion.div>
    </dialog>
  );
}
import { initJournal } from "./core";
function App({ rules }) {
  useEffect(() => {
    const message = () =>
      toastMsg("Gagal menyimpan data pribadi. Periksa ruang penyimpanan.");
    window.addEventListener("formlab-storage-error", message);
    return () => window.removeEventListener("formlab-storage-error", message);
  }, []);
  const sync = useRef(),
    voice = useRef();
  const rest = useRef(null);
  const [skippedTrend, skipTrend] = useState(0);
  const [restSeconds, setRest] = useState(() =>
    Number(localStorage.getItem("rest-seconds") ?? 15),
  );
  const [restAudio, setRestAudio] = useState(
    () => localStorage.getItem("rest-audio") !== "false",
  );
  const [offline, setOffline] = useState("Menyiapkan akses offline…");
  const [settings, setSettings] = useState(() => ({
    calibrate: localStorage.getItem("coach-calibrate") !== "false",
    voice: localStorage.getItem("coach-voice") === "true",
    planned: localStorage.getItem("coach-planned") === "true",
    trends: localStorage.getItem("coach-trends") !== "false",
    stats: localStorage.getItem("coach-stats") === "true",
  }));
  useEffect(() => {
    if (!("serviceWorker" in navigator) || window.Formlab) {
      setOffline("Cache offline tidak tersedia");
      return;
    }
    const fail = () =>
      setOffline("Cache belum siap. Periksa koneksi dan penyimpanan.");
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        reg.installing?.addEventListener("statechange", (e) => {
          if (e.target.state === "redundant") fail();
        });
        navigator.serviceWorker.ready.then(() => setOffline("Siap offline"));
      })
      .catch(fail);
  }, []);
  const [variant, setVariant] = useState(() => {
    const v = localStorage.getItem("formlab-model");
    return Object.hasOwn(variants, v) || v === "auto" ? v : "lite";
  });
  const [status, setStatus] = useState({});
  const [kg, weigh] = useState(0);
  const [session, change] = useState(initial),
    [t, seekTo] = useState(1.6),
    [playing, play] = useState(false),
    [rate, setRate] = useState(1);
  const [show, setShow] = useState(true),
    [ghost, setGhost] = useState(false),
    [panel, open] = useState(""),
    [nav, page] = useState("Studio");
  const [busy, progress] = useState(null),
    [message, notify] = useState(""),
    [name, setName] = useState(vault.getItem("name") || "Atlet");
  const [draft, setDraft] = useState(initial.exercise),
    [file, choose] = useState(null),
    [history, reload] = useState([]),
    [goal, target] = useState(10),
    [sets, setSets] = useState(1),
    [front, flip] = useState(true);
  const [live, setLive] = useState(false),
    [marks, mark] = useState([]),
    [measure, measureMode] = useState(false),
    [cm, scale] = useState(45),
    [selected, select] = useState(null),
    [exporting, exportMode] = useState(false);
  const video = useRef(),
    canvas = useRef(),
    overlay = useRef(),
    opts = useRef(),
    box = useRef(),
    run = useRef(),
    cancel = useRef(0),
    toast = useRef(),
    rec = useRef(),
    demoTimer = useRef(),
    endAt = useRef(),
    camera = useRef();
  const { frames, ratio, duration, exercise, example, width } = session;
  const src = useMemo(
    () =>
      example
        ? "/sample.mp4"
        : session.blob
          ? URL.createObjectURL(session.blob)
          : session.playback || "",
    [session.blob, example, session.playback],
  );
  useEffect(
    () => () => {
      if (src.startsWith("blob:")) URL.revokeObjectURL(src);
    },
    [src],
  );
  const report = useMemo(
    () =>
      session.liveReport || analyze(exercise, ratio, frames, session.goal || 0),
    [session],
  );
  const rule = rules.find((r) => r.ID === exercise),
    reps = report.Reps,
    count = reps.length,
    held = rule.Mode === "hold";
  let mean = count ? reps.reduce((n, r) => n + r.End - r.Start, 0) / count : 0;
  const peak = pos(frames, t),
    current = selected ?? reps.findIndex((r) => r.Start <= t && r.End >= t);
  const active = reps[current],
    jointAt = (r) => report.Readings[pos(frames, r.Peak)];
  opts.current = {
    livePoints: session.livePoints,
    frames,
    report,
    t,
    visible: show,
    ghost,
    ratio,
    marks,
    joint: rule.Joint,
    rule,
  };
  function toastMsg(msg) {
    notify(msg);
    clearTimeout(toast.current);
    toast.current = setTimeout(() => notify(""), 3500);
  }
  function refresh() {
    store("getAll")
      .then((items) =>
        reload(items.filter((s) => !s.deleted).sort((a, b) => b.date - a.date)),
      )
      .catch(() => toastMsg("Penyimpanan lokal tidak tersedia."));
  }
  useEffect(() => {
    if (window.Formlab) document.documentElement.classList.add("android");
    const hide = () => {
      if (live && document.hidden && camera.current) rec.current();
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [live]);
  useEffect(() => {
    refresh();
    sync.current = startSync(refresh, setStatus);
    return () => {
      sync.current.dispose();
      stopStream();
      clearTimeout(toast.current);
    };
  }, []);
  useEffect(() => {
    if (nav !== "Studio") return;
    overlay.current = createOverlay(canvas.current, opts);
    return () => overlay.current.destroy();
  }, [nav, ratio]);
  useEffect(() => {
    if (nav === "Studio") overlay.current?.render();
  }, [t, show, ghost, frames, marks, nav, ratio]);
  useEffect(() => {
    if (!playing || live) return;
    let id;
    const tick = () => {
      const v = video.current;
      if (!v) return;
      let n = src
        ? v.currentTime
        : ((performance.now() - demoTimer.current) * rate) / 1000;
      if (n >= duration || n >= endAt.current) {
        pause();
        seekTo(Math.min(n, duration));
        endAt.current = undefined;
        return;
      }
      seekTo(n);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, src, rate, duration, live]);
  function pause() {
    video.current?.pause();
    play(false);
  }
  function seek(n) {
    if (live) return;
    n = Math.max(0, Math.min(duration, n));
    seekTo(n);
    if (video.current && src) video.current.currentTime = n;
    demoTimer.current = performance.now() - (1000 * n) / rate;
  }
  function start(at = t, until) {
    endAt.current = until;
    seek(at >= duration - 0.08 ? 0 : at);
    if (src) {
      video.current.playbackRate = rate;
      video.current.play().catch(() => play(false));
    }
    play(true);
  }
  function jump(i) {
    pause();
    select(i);
    seek(reps[i].Peak);
    box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function dialog(s) {
    pause();
    open(s);
  }
  function reset(s) {
    // The camera already owns the video element when its metadata is ready.
    // Pausing it here would feed the detector the same frame for every sample.
    if (!video.current?.srcObject) pause();
    page("Studio");
    open("");
    select(null);
    endAt.current = undefined;
    setGhost(false);
    mark(s.marks || []);
    scale(s.cm || 45);
    measureMode(false);
    change(s);
    seekTo(s.example ? 1.6 : 0);
    setRate(1);
  }
  function stopStream() {
    voice.current?.close();
    voice.current = null;
    clearTimeout(run.current);
    camera.current?.getTracks().forEach((t) => t.stop());
    camera.current = null;
  }
  async function save(s = session, auto = false) {
    try {
      const obj = {
        ...s,
        marks: auto ? [] : marks,
        cm,
        blob: undefined,
        playback: undefined,
        date: s.date || Date.now(),
        updated: Date.now(),
      };
      await store("put", s.id, obj);
      sync.current.run();
      refresh();
      if (!auto) toastMsg("Tersimpan di riwayat perangkat");
    } catch (e) {
      toastMsg("Gagal menyimpan. Periksa ruang penyimpanan.");
    }
  }
  function handleFile(f) {
    if (f) {
      weigh(0);
      choose(f);
      setDraft(exercise);
      dialog("Unggah video");
    }
  }
  async function analyzeFile() {
    const v = document.createElement("video"),
      url = URL.createObjectURL(file);
    v.muted = true;
    v.playsInline = true;
    const token = ++cancel.current;
    open("");
    progress(0);
    try {
      await new Promise((ok, fail) => {
        v.onloadeddata = ok;
        v.onerror = () =>
          fail(Error("Format tidak didukung. Gunakan MP4 H.264."));
        v.src = url;
      });
      if (
        !v.videoHeight ||
        v.videoWidth / v.videoHeight < 0.1 ||
        v.videoWidth / v.videoHeight > 10
      )
        throw Error("Rasio video tidak didukung.");
      if (!Number.isFinite(v.duration) || v.duration > 180 || v.duration < 0.2)
        throw Error("Gunakan video berdurasi 0,2–180 detik.");
      const update = (n) => {
        if (token === cancel.current) progress(Math.min(0.99, n));
      };
      if (token !== cancel.current) return;
      const chosen = await selectModel(
        v,
        variant,
        () => token !== cancel.current,
      );
      const f = window.Formlab?.gallery
        ? await galleryNative(chosen, v.duration, update)
        : await readVideo(v, update, () => token !== cancel.current, chosen);
      if (token !== cancel.current) return;
      const s = {
        id: uid(),
        exercise: draft,
        model: chosen,
        kg,
        name: file.name,
        frames: f,
        width: v.videoWidth,
        ratio: v.videoWidth / v.videoHeight,
        duration: v.duration,
        blob: file,
      };
      reset(s);
      save(s, true);
      choose(null);
    } catch (e) {
      if (token === cancel.current) toastMsg(e.message);
    } finally {
      URL.revokeObjectURL(url);
      v.removeAttribute("src");
      if (token === cancel.current) progress(null);
    }
  }
  async function startCamera() {
    if (window.Formlab?.camera) {
      open("");
      captureNative(
        {
          id: uid(),
          exercise: draft,
          label: rules.find((r) => r.ID === draft).Name,
          hold: rules.find((r) => r.ID === draft).Mode === "hold",
          kg,
          sets,
          goal,
          front,
          model: variant,
        },
        (s) => {
          reset(s);
          save(s, true);
        },
        toastMsg,
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      toastMsg("Kamera perlu HTTPS, localhost, atau APK.");
      return;
    }
    const token = ++cancel.current;
    open("");
    progress(0);
    try {
      voice.current = speaker(
        settings.voice || (sets > 1 && restSeconds > 0 && restAudio),
      );
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: front ? "user" : "environment",
          width: { ideal: 720 },
        },
        audio: false,
      });
      if (cancel.current !== token) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      camera.current = stream;
      const v = video.current;
      v.srcObject = stream;
      await v.play();
      let chosen = await selectModel(
        v,
        variant,
        () => token !== cancel.current,
      );
      try {
        await model(chosen);
      } catch (err) {
        if (variant !== "auto" || chosen === "lite") throw err;
        chosen = "lite";
        await model(chosen);
      }
      if (token !== cancel.current) return;
      const limit = cameraLimit(
        sets,
        goal,
        rules.find((m) => m.ID === draft).Mode === "hold",
        restSeconds,
      );
      const measurePerf = settings.stats ? meter() : null;
      const base = {
        id: uid(),
        exercise: draft,
        model: chosen,
        kg,
        name: "Kamera",
        frames: [],
        width: v.videoWidth,
        ratio: v.videoWidth / v.videoHeight,
        duration: 0,
        goal,
        sets,
      };
      reset(base);
      skipTrend(0);
      setLive(true);
      progress(null);
      const frames = [],
        start = performance.now(),
        chunks = [],
        readings = [],
        results = [];
      if (
        !window.gerakStart(
          draft,
          base.ratio,
          settings.calibrate,
          goal,
          settings.planned,
          !settings.trends,
        )
      )
        throw Error("Format video tidak didukung");
      let recorder;
      try {
        recorder = new MediaRecorder(stream, { videoBitsPerSecond: 1800000 });
        recorder.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        recorder.start();
      } catch {}
      const step = counter(goal, sets);
      const clock = (rest.current = restClock(restSeconds));
      let ready = !settings.calibrate;
      rec.current = () => {
        setLive(false);
        if (v) v.srcObject = null;
        if (measurePerf && frames.length) {
          const reports = JSON.parse(vault.getItem("formlab-bench") || "{}");
          reports[variant] = measurePerf.summary(
            variant,
            chosen,
            v.videoWidth || base.width,
            Math.round(base.width / base.ratio),
          );
          vault
            .setItem("formlab-bench", JSON.stringify(reports))
            .catch(() => toastMsg("Ringkasan performa tidak tersimpan."));
        }
        const final = { ...base, frames, duration: frames.at(-1)?.t || 0 };
        const finish = (blob) => {
          if (ready) {
            reset({ ...final, blob });
            save(final, true);
          } else {
            reset(session);
            toastMsg("Kalibrasi belum selesai. Sesi tidak disimpan.");
          }
        };
        if (recorder && recorder.state === "recording") {
          recorder.onstop = () =>
            finish(new Blob(chunks, { type: recorder.mimeType }));
          recorder.stop();
        } else finish();
        stopStream();
      };
      function loop() {
        if (!camera.current) return;
        let rDelay = 100;
        let n = (performance.now() - start) / 1000;
        if (document.hidden || n >= limit) {
          rec.current();
          return;
        }
        try {
          const before = performance.now();
          const { remaining, resumed } = clock.tick(n);
          if (remaining) rDelay = 450;
          const frame = remaining
            ? { t: Math.round(n * 1000) / 1000, p: [] }
            : scan(v, n);
          const perf = measurePerf?.(
            remaining ? null : performance.now() - before,
          );
          const r = JSON.parse(window.gerakPush(JSON.stringify(frame)));
          ready = r.Coach.Ready;
          frames.push(ready ? frame : { t: frame.t, p: [] });
          if (resumed && restAudio) voice.current?.cue("start");
          else if (!remaining && settings.voice)
            voice.current?.cue(r.Coach.Voice);
          readings.push(...r.Readings);
          results.push(...r.Reps);
          r.Readings = readings;
          r.Reps = results;
          const state = step(r, results.length);
          clock.enter(n, state);
          r.Hint = state.hint;
          change({
            ...base,
            frames,
            duration: n,
            liveReport: r,
            livePoints: frame.p,
            perf,
            set: state.currentSet,
            remaining,
          });
          seekTo(n);
          if (state.done) {
            rec.current();
            return;
          }
        } catch (e) {
          toastMsg("Pelacakan terhenti. " + e.message);
          rec.current();
          return;
        }
        run.current = setTimeout(loop, rDelay);
      }
      loop();
    } catch (e) {
      stopStream();
      progress(null);
      toastMsg(
        e.message?.startsWith("Model ")
          ? e.message
          : "Kamera tidak tersedia. Periksa izin dan coba lagi.",
      );
    }
  }
  async function exportMovie() {
    const v = video.current;
    if (!src || !window.MediaRecorder)
      return toastMsg(
        "Ekspor rekaman perlu video asli dan dukungan MediaRecorder.",
      );
    open("");
    pause();
    exportMode(true);
    setRate(1);
    seek(0);
    const c = document.createElement("canvas");
    c.width = 2 * Math.round(Math.min(width, 1280, 1280 * ratio) / 2);
    c.height = 2 * Math.round(c.width / ratio / 2);
    const ctx = c.getContext("2d"),
      chunks = [];
    let stream, recorder, id;
    try {
      stream = c.captureStream(24);
      recorder = new MediaRecorder(stream, {
        mimeType: "video/webm",
        videoBitsPerSecond: 1600000,
      });
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        cancelAnimationFrame(id);
        stream.getTracks().forEach((t) => t.stop());
        download(new Blob(chunks, { type: "video/webm" }), "formlab.webm");
        exportMode(false);
        pause();
      };
      recorder.start();
      v.playbackRate = 1;
      await v.play();
      function paintFrame() {
        const n = v.currentTime;
        ctx.drawImage(v, 0, 0, c.width, c.height);
        paint(ctx, { ...opts.current, t: n }, c.width, c.height);
        const past = reps.filter((r) => r.End <= n),
          last = past.at(-1);
        ctx.fillStyle = "#131915df";
        ctx.fillRect(10, 10, 300, 46);
        ctx.fillStyle = "#c2fa52";
        ctx.font = "bold 18px sans-serif";
        ctx.fillText(
          "Formlab   ·   " +
            past.length +
            " " +
            report.Unit +
            "   ·   " +
            (last ? last.Score + " / 100   " + last.Grade : "N/A"),
          24,
          39,
        );
        seekTo(n);
        if (v.ended || v.paused) recorder.stop();
        else id = requestAnimationFrame(paintFrame);
      }
      paintFrame();
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      exportMode(false);
      toastMsg("Ekspor WebM tidak didukung di perangkat ini.");
    }
  }
  const navItems = [
    ["Studio", ScanLine],
    ["Program", CalendarDays],
    ["Progres", ChartSpline],
    ["Riwayat", History],
  ];
  const pick = (
    <label className="pick">
      <Dumbbell size={19} />
      <select
        aria-label="Jenis latihan"
        value={exercise}
        disabled={live}
        onChange={(e) => {
          reset({ ...session, id: uid(), exercise: e.target.value });
          seek(0);
        }}
      >
        {rules.map((r) => (
          <option key={r.ID} value={r.ID}>
            {r.Name}
          </option>
        ))}
      </select>
      <ChevronDown size={16} />
    </label>
  );
  const options = (
    <>
      <label className="field">
        Jenis latihan
        <select
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            target(
              rules.find((r) => r.ID === e.target.value).Mode === "hold"
                ? 30
                : 10,
            );
          }}
        >
          {rules.map((r) => (
            <option key={r.ID} value={r.ID}>
              {r.Name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="models">
        <legend>Model pose</legend>
        <div>
          {[...Object.keys(variants), "auto"].map((v) => (
            <label key={v}>
              <input
                type="radio"
                name="model"
                value={v}
                checked={variant === v}
                onChange={() => {
                  setVariant(v);
                  localStorage.setItem("formlab-model", v);
                }}
              />
              <span>{v[0].toUpperCase() + v.slice(1)}</span>
            </label>
          ))}
        </div>
        <small>
          {
            {
              auto: "Uji kecepatan Lite, lalu pilih model",
              lite: "Paling ringan untuk kamera langsung",
              full: "Seimbang untuk latihan harian",
              heavy: "Perlu lebih banyak daya dan memori",
            }[variant]
          }{" "}
          · {offline}
        </small>
      </fieldset>
      <NumberInput
        label="Beban tambahan"
        value={kg}
        min={0}
        max={1500}
        step={0.5}
        unit="kg"
        onValueChange={(n) => weigh(n || 0)}
      />
      <p>{rules.find((r) => r.ID === draft).Cue}</p>
    </>
  );
  function cameraDialog(id, planned) {
    page("Studio");
    setDraft(id);
    weigh(planned?.Kg || 0);
    setSets(planned?.Sets || 1);
    target(
      planned?.Goal ||
        (rules.find((r) => r.ID === id).Mode === "hold" ? 30 : 10),
    );
    dialog("Mulai kamera");
  }
  const markText = [
    "Tandai ujung pertama benda acuan",
    "Tandai ujung kedua benda acuan",
    "Tandai posisi awal barbel",
    "Geser waktu maju, lalu tandai barbel",
  ];
  const trace = useMemo(
    () =>
      marks.length >= 4
        ? JSON.parse(
            window.gerakPath(
              JSON.stringify({ marks, cm: Number(cm), ratio, width }),
            ),
          )
        : null,
    [marks, cm, ratio, width],
  );
  const pathSummary = trace?.Valid ? (
    <>
      Rata-rata {trace.Speed.toFixed(2)} m/s · Segmen tercepat{" "}
      {trace.Peak.toFixed(2)} m/s
      <br />
      Jarak {trace.Distance.toFixed(2)} m · Vertikal{" "}
      {(trace.Vertical * 100).toFixed(1)} cm · Horizontal{" "}
      {(trace.Horizontal * 100).toFixed(1)} cm
    </>
  ) : (
    trace?.Error
  );
  function addMark(e) {
    if (!measure || marks.length >= 34) return;
    pause();
    const b = e.currentTarget.getBoundingClientRect();
    mark([
      ...marks,
      {
        x: (e.clientX - b.left) / b.width,
        y: (e.clientY - b.top) / b.height,
        t,
      },
    ]);
  }
  return (
    <>
      <header>
        <div className="wrap row">
          <a
            className="brand"
            onClick={() => {
              if (!live) page("Studio");
            }}
          >
            <img src="/logo.svg" alt="" />
            Formlab
          </a>
          <nav>
            {navItems.map(([n, I]) => (
              <button
                key={n}
                disabled={live}
                onClick={() => {
                  pause();
                  page(n);
                  if (n === "Riwayat") sync.current.run();
                  refresh();
                }}
                className={nav === n ? "on" : ""}
              >
                <I />
                {n}
              </button>
            ))}
          </nav>
          <div className="actions">
            <button
              disabled={live}
              onClick={() => dialog("Panduan")}
              className="help"
              aria-label="Panduan"
            >
              <CircleHelp />
              <span>Panduan</span>
            </button>
            <button
              aria-label="Profil"
              className="avatar"
              disabled={live}
              onClick={() => dialog("Profil")}
            >
              {name.slice(0, 2).toUpperCase()}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <input
          hidden
          id="upload"
          type="file"
          accept="video/*"
          onChange={(e) => {
            handleFile(e.target.files[0]);
            e.target.value = "";
          }}
        />
        {nav === "Studio" ? (
          <>
            <div className="heading row">
              <div>
                <h1>Analisis gerakan</h1>
                <p>
                  {live
                    ? "Pelacakan kamera aktif"
                    : example
                      ? "Jelajahi contoh atau mulai sesi latihanmu sendiri."
                      : session.name +
                        (session.model
                          ? " · " +
                            session.model[0].toUpperCase() +
                            session.model.slice(1)
                          : "")}
                </p>
              </div>
              <div className="actions">
                {live ? (
                  <button className="dark" onClick={() => rec.current()}>
                    <Square />
                    Selesai
                  </button>
                ) : (
                  <>
                    <button
                      className="white"
                      onClick={() => document.getElementById("upload").click()}
                    >
                      <Upload />
                      Unggah video
                    </button>
                    <button
                      className="green"
                      onClick={() => cameraDialog(exercise)}
                    >
                      <Video />
                      Mulai kamera
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="layout">
              <section
                className="player"
                ref={box}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!live) handleFile(e.dataTransfer.files[0]);
                }}
              >
                <div className="screen">
                  <div
                    className="film"
                    style={{
                      aspectRatio: ratio,
                      width: window.Formlab
                        ? "min(100%, " + ratio * 560 + "px)"
                        : "min(100%, " + ratio * 62 + "vh)",
                    }}
                    onClick={(e) => {
                      if (measure) addMark(e);
                      else if (!live) playing ? pause() : start();
                    }}
                  >
                    <video
                      ref={video}
                      preload="auto"
                      playsInline
                      muted
                      src={src || undefined}
                      onLoadedMetadata={() => {
                        if (src && !live) video.current.currentTime = t;
                      }}
                    />
                    <div className="ink" ref={canvas} />
                  </div>
                  <div className="hud row">
                    <span>
                      <i />
                      {live
                        ? "Kamera aktif"
                        : example
                          ? "Video contoh"
                          : src
                            ? "Video lokal"
                            : "Putar pose"}
                    </span>
                    <div className="tools">
                      <button
                        title="Tampilkan kerangka"
                        aria-label="Kerangka"
                        aria-pressed={show}
                        onClick={() => setShow(!show)}
                      >
                        <PersonStanding />
                      </button>
                      <button
                        title="Lapisan sasaran / pembanding sesi"
                        aria-label="Pembanding"
                        aria-pressed={!!ghost}
                        onClick={() => {
                          let next = ghost === 1 ? 2 : ghost === 2 ? 0 : 1;
                          setGhost(next);
                          if (next)
                            toastMsg(
                              next === 1
                                ? "Garis biru menunjukkan target sudut 2D selama repetisi."
                                : "Biru = repetisi terbaik lain di sisi yang sama, jika tersedia.",
                            );
                        }}
                      >
                        <Layers />
                      </button>
                    </div>
                  </div>
                  {!!ghost && (
                    <div className="ghost">
                      ● {ghost === 1 ? "Target sudut" : "Pembanding sesi"}
                    </div>
                  )}
                </div>
                {live && (
                  <div className="live" data-level={report.Coach?.Level}>
                    <strong>
                      {report.Coach?.Ready === false
                        ? "Kalibrasi"
                        : session.model.toUpperCase()}{" "}
                      ·{" "}
                    </strong>
                    Set {session.set || 1}/{sets} ·{" "}
                    {held ? report.Current : count} /{" "}
                    {held ? goal : goal * sets} {report.Unit}
                    {session.remaining ? (
                      <div className="rest-clock row">
                        <strong role="timer">
                          Istirahat · {session.remaining} dtk
                        </strong>
                        <button onClick={() => rest.current?.skip()}>
                          Lewati jeda
                        </button>
                      </div>
                    ) : (
                      <div role="status">
                        {report.Coach?.TrendSet &&
                        skippedTrend === report.Coach.TrendSet
                          ? "Lanjutkan sesuai kemampuan."
                          : report.Coach?.Text || report.Hint}
                        {!!report.Coach?.TrendSet &&
                          skippedTrend !== report.Coach.TrendSet && (
                            <button
                              onClick={() => skipTrend(report.Coach.TrendSet)}
                            >
                              Lewati saran
                            </button>
                          )}
                      </div>
                    )}
                    {!session.remaining && report.Coach && (
                      <div>
                        Sinyal pose ·{" "}
                        {report.Coach.Ready
                          ? (report.Readings.at(-1)?.Confidence ?? 0)
                          : report.Coach.Visibility}
                        %
                      </div>
                    )}
                    {report.Coach?.Detected && (
                      <div>
                        Terdeteksi ·{" "}
                        {
                          rules.find((r) => r.ID === report.Coach.Detected)
                            ?.Name
                        }
                      </div>
                    )}
                    {session.perf && <div>{session.perf}</div>}
                  </div>
                )}
                {!live && (
                  <div className="transport">
                    <div className="track">
                      <progress max={duration || 1} value={t} />
                      {reps.map((r, i) => (
                        <i
                          key={i}
                          style={{ left: (100 * r.Peak) / duration + "%" }}
                        />
                      ))}
                      <input
                        aria-label="Waktu video"
                        type="range"
                        min="0"
                        max={duration}
                        step=".01"
                        value={t}
                        onChange={(e) => {
                          select(null);
                          endAt.current = undefined;
                          seek(+e.target.value);
                        }}
                      />
                    </div>
                    <div className="row">
                      <div className="actions">
                        <button
                          className="play"
                          aria-label={playing ? "Jeda" : "Putar"}
                          onClick={() => {
                            select(null);
                            playing ? pause() : start();
                          }}
                        >
                          {playing ? (
                            <Pause fill="currentColor" />
                          ) : (
                            <Play fill="currentColor" />
                          )}
                        </button>
                        <span>
                          {time(t)} <em>/ {time(duration)}</em>
                        </span>
                      </div>
                      <div className="actions">
                        <button
                          aria-label="Kecepatan"
                          onClick={() => {
                            let v = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1;
                            setRate(v);
                            if (video.current) video.current.playbackRate = v;
                            demoTimer.current =
                              performance.now() - (t * 1000) / v;
                          }}
                        >
                          {rate}×
                        </button>
                        <button
                          aria-label="Ukur kecepatan barbel"
                          title="Ukur kecepatan barbel"
                          onClick={() => {
                            pause();
                            measureMode(!measure);
                          }}
                        >
                          <Scan />
                        </button>
                        <button
                          aria-label="Perbesar"
                          onClick={() =>
                            document.fullscreenElement
                              ? document.exitFullscreen()
                              : box.current
                                  .requestFullscreen()
                                  .catch(() =>
                                    toastMsg("Layar penuh tidak didukung."),
                                  )
                          }
                        >
                          <Maximize2 />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>
              <section className="card summary">
                <div className="row">
                  {pick}
                  <button
                    className="icon"
                    title="Simpan sesi"
                    aria-label="Simpan sesi"
                    disabled={live}
                    onClick={() => save()}
                  >
                    <Bookmark
                      fill={
                        history.some((s) => s.id === session.id)
                          ? "currentColor"
                          : "none"
                      }
                    />
                  </button>
                </div>
                {!live &&
                  (report.Sequence?.length || 0) <= 1 &&
                  report.Detected &&
                  report.Detected !== exercise && (
                    <button
                      className="coach-match"
                      onClick={() =>
                        reset({
                          ...session,
                          id: uid(),
                          exercise: report.Detected,
                          goal: undefined,
                          sets: undefined,
                        })
                      }
                    >
                      Mirip {rules.find((r) => r.ID === report.Detected)?.Name}{" "}
                      · Hitung ulang
                    </button>
                  )}
                <div className="summarybody">
                  <Ring score={report.Score} grade={report.Grade} />
                  <div>
                    <small>Skor teknik</small>
                    <h2>Grade {report.Grade}</h2>
                    <p>
                      {count
                        ? report.Score >= 90
                          ? "Sangat baik"
                          : report.Score >= 80
                            ? "Baik"
                            : report.Score >= 70
                              ? "Cukup baik"
                              : "Perlu latihan"
                        : "Belum dinilai"}
                    </p>
                  </div>
                </div>
                {!live && !example && report.Advice?.length > 0 && (
                  <div className="coach-tips">
                    {report.Advice.map((a) => (
                      <p key={a.Set}>
                        <b>
                          {session.goal ? "Set " + a.Set : "Fokus"} · {a.Count}{" "}
                          {report.Unit}
                        </b>{" "}
                        {a.Text}
                      </p>
                    ))}
                  </div>
                )}
                <div className="numbers">
                  {[
                    [
                      Activity,
                      held ? "Waktu valid" : "Repetisi",
                      count,
                      held ? "dtk" : "rep",
                    ],
                    [Timer, "Durasi", time(duration), ""],
                    [
                      ChartSpline,
                      held ? "Kontinu" : "Tempo",
                      held ? report.Current : count ? fmt(mean) : "—",
                      held ? "dtk" : "dtk/rep",
                    ],
                  ].map(([I, l, n, u]) => (
                    <div key={l}>
                      <small>
                        <I />
                        {l}
                      </small>
                      <strong>{n}</strong> <em>{u}</em>
                    </div>
                  ))}
                </div>
                <Graph
                  rows={report.Readings}
                  index={peak}
                  seek={(x) => {
                    if (!live) {
                      pause();
                      seek(x * duration);
                    }
                  }}
                />
                <button
                  className="dark full"
                  disabled={live}
                  onClick={() => dialog("Laporan sesi")}
                >
                  <FileText />
                  Lihat laporan
                  <ArrowUpRight />
                </button>
              </section>
            </div>
            {measure && (
              <section className="card measure">
                <div className="row">
                  <h2>Lintasan barbel 2D</h2>
                  <button
                    aria-label="Tutup pengukuran"
                    onClick={() => measureMode(false)}
                  >
                    <X />
                  </button>
                </div>
                <p>
                  Gunakan kamera diam. Pada video, tandai dua ujung benda yang
                  panjangnya diketahui di bidang gerak barbel, lalu satu titik
                  yang sama pada barbel di beberapa waktu berbeda.
                </p>
                <div className="row">
                  <NumberInput
                    value={cm}
                    label="Panjang acuan"
                    unit="cm"
                    min={1}
                    max={500}
                    onValueChange={(v) => scale(v || 1)}
                  />
                  <button className="white" onClick={() => mark([])}>
                    <RotateCcw />
                    Ulangi
                  </button>
                </div>
                <b>{markText[marks.length] || pathSummary}</b>
                {trace?.Valid && (
                  <p>
                    Lintasan 2D · {trace.Points}/32 titik. Geser waktu untuk
                    menambah titik.
                  </p>
                )}
                <BarTracker
                  src={src}
                  marks={marks}
                  t={t}
                  duration={duration}
                  pause={pause}
                  onResult={(points) => {
                    pause();
                    mark(points);
                    seek(points.at(-1).t);
                  }}
                />
                {marks.length > 0 && (
                  <button
                    className="white"
                    onClick={() => mark(marks.slice(0, -1))}
                  >
                    Urungkan titik
                  </button>
                )}
              </section>
            )}
            <section className="card detail">
              <div className="row">
                <h2>
                  {held ? "Detail per detik" : "Detail repetisi"}{" "}
                  <span>{count}</span>
                </h2>
                <button onClick={() => csv(report, frames)} disabled={!count}>
                  <Download />
                  Unduh CSV
                </button>
              </div>
              {!count ? (
                <p>
                  {report.Hint} {rule.Cue}
                </p>
              ) : (
                <div className="strip">
                  {reps.map((r, i) => (
                    <button
                      disabled={live}
                      key={i}
                      onClick={() => jump(i)}
                      className={current === i ? "highlight" : ""}
                    >
                      <small>
                        {held ? "Detik" : "Rep"}{" "}
                        {String(i + 1).padStart(2, "0")}
                      </small>
                      <b>{r.Score}</b>
                      <i style={{ width: r.Score + "%" }} />
                    </button>
                  ))}
                </div>
              )}
              {active && (
                <div className="review">
                  <div className="row">
                    <b>
                      {held ? "Detik" : "Rep"} {current + 1} · {active.Side} ·{" "}
                      {active.Grade}
                    </b>
                    <span>
                      {fmt(active.End - active.Start)} dtk ·{" "}
                      {degree(active.Angle)}
                    </span>
                  </div>
                  <p>
                    {!held && (
                      <>
                        Set {active.Set} · Rentang {degree(active.Arc)} ·{" "}
                        {Math.round(active.Speed)}°/dtk
                        <br />
                        <b>{quality[active.Kind]}</b> · Menuju titik balik{" "}
                        {active.Inbound} · Jeda {active.Pause} · Kembali{" "}
                        {active.Return} dtk
                        <br />
                      </>
                    )}
                    {active.Cue}
                    <br />
                    Sinyal pose {active.Confidence}%
                    {!held &&
                      ` · Target ${active.Personal ? "pribadi" : "awal"} ${degree(active.Target)}`}
                    {active.Angle3D == null
                      ? " · 2D"
                      : ` · Estimasi 3D ${degree(active.Angle3D)}`}
                    <br />
                    Pada titik puncak, sudut lutut{" "}
                    {degree(jointAt(active)?.Knee)} dan kemiringan punggung{" "}
                    {degree(jointAt(active)?.Back)}.
                  </p>
                  {!live && (
                    <Reference
                      key={session.id + ":" + exercise + ":" + current}
                      exercise={exercise}
                      rep={active}
                      held={held}
                      example={example}
                    />
                  )}
                  {active.Joints && (
                    <details className="joint-pairs">
                      <summary>Bandingkan sisi tubuh</summary>
                      <p>
                        Sudut pada titik puncak, dari sisi tubuh Anda. 3D
                        memakai estimasi kedalaman kamera. 2D memakai proyeksi
                        gambar.
                      </p>
                      <table>
                        <thead>
                          <tr>
                            <th>Sendi</th>
                            <th>Kiri</th>
                            <th>Kanan</th>
                            <th>Selisih</th>
                          </tr>
                        </thead>
                        <tbody>
                          {active.Joints.map((j) => (
                            <tr key={j.Joint}>
                              <th scope="row">
                                {j.Joint} <small>{j.Mode}</small>
                              </th>
                              {[j.Left, j.Right, j.Difference].map((v, i) => (
                                <td key={i}>{v == null ? "—" : degree(v)}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p>
                        — berarti data kurang. Selisih wajar saat bergerak
                        bergantian. Angka ini tidak mengubah skor dan bukan
                        diagnosis.
                      </p>
                    </details>
                  )}
                  <div className="actions">
                    {Object.entries(active.Parts).map(([k, v]) => (
                      <span key={k}>
                        {k} <b>{v}</b>
                      </span>
                    ))}
                  </div>
                  {!live && (
                    <div className="actions">
                      <button
                        className="white"
                        onClick={() => start(active.Start, active.End)}
                      >
                        <Play />
                        Putar ulang
                      </button>
                      <button
                        className="white"
                        onClick={() => gif(opts.current, active)}
                      >
                        <Download />
                        GIF pose
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        ) : nav !== "Riwayat" ? (
          <Training
            page={nav}
            status={status}
            run={() => sync.current.run()}
            {...{ rules, reset, history, Modal }}
            start={cameraDialog}
            toast={toastMsg}
          />
        ) : (
          <Journal
            {...{
              history,
              rules,
              reset,
              initial,
              dialog,
              status,
              refresh,
              toastMsg,
            }}
            start={cameraDialog}
            sync={sync.current}
          />
        )}
      </main>
      {panel && (
        <Modal title={panel} close={() => open("")}>
          {panel === "Unggah video" && (
            <>
              <p>{file?.name}</p>
              {options}
              <p>Video maksimal 3 menit. Analisis berjalan di perangkat ini.</p>
              <AnalysisConsent onStart={analyzeFile}>
                Analisis video
                <ArrowUpRight />
              </AnalysisConsent>
            </>
          )}
          {panel === "Mulai kamera" && (
            <>
              {options}
              <div className="row fields">
                <NumberInput
                  label="Set"
                  value={sets}
                  onValueChange={(n) => setSets(n || 1)}
                  min={1}
                  max={10}
                />
                <NumberInput
                  label={
                    rules.find((r) => r.ID === draft).Mode === "hold"
                      ? "Detik per set"
                      : "Repetisi per set"
                  }
                  min={1}
                  max={150}
                  value={goal}
                  onValueChange={(n) => target(n || 1)}
                />
              </div>
              {sets > 1 && (
                <div className="rest-options">
                  <label className="field">
                    Istirahat antarset
                    <select
                      value={restSeconds}
                      onChange={(e) => {
                        setRest(+e.target.value);
                        localStorage.setItem("rest-seconds", e.target.value);
                      }}
                    >
                      {[0, 15, 30, 45, 60].map((n) => (
                        <option value={n} key={n}>
                          {n ? n + " detik" : "Tanpa jeda"}
                        </option>
                      ))}
                    </select>
                  </label>
                  {restSeconds > 0 && (
                    <label>
                      <input
                        type="checkbox"
                        checked={restAudio}
                        onChange={(e) => {
                          setRestAudio(e.target.checked);
                          localStorage.setItem(
                            "rest-audio",
                            String(e.target.checked),
                          );
                        }}
                      />{" "}
                      Suara saat jeda selesai
                    </label>
                  )}
                  <small>
                    Kamera tetap merekam selama jeda. Penghitungan berhenti
                    sementara.
                  </small>
                  {(sets - 1) * restSeconds +
                    (rules.find((m) => m.ID === draft).Mode === "hold"
                      ? goal * sets
                      : 4 * goal * sets) +
                    15 * sets >
                    600 && (
                    <p role="alert">
                      Kurangi jeda atau target agar sesi muat dalam 10 menit.
                    </p>
                  )}
                </div>
              )}
              <fieldset className="coach-settings">
                <legend>Pelatih langsung</legend>
                {Object.entries({
                  calibrate: "Kalibrasi seluruh tubuh",
                  voice: "Suara bahasa Indonesia",
                  planned: "Tempo pelan terencana",
                  trends: "Saran jeda saat teknik turun",
                  stats: "Tampilkan performa",
                }).map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      type="checkbox"
                      checked={settings[key]}
                      onChange={(e) => {
                        setSettings({ ...settings, [key]: e.target.checked });
                        localStorage.setItem(
                          "coach-" + key,
                          String(e.target.checked),
                        );
                        if (key === "voice" && e.target.checked)
                          new Audio("/coach/test.wav")
                            .play()
                            .catch(() => toastMsg("Periksa izin audio."));
                      }}
                    />
                  </label>
                ))}
              </fieldset>
              <button className="white full" onClick={() => flip(!front)}>
                <SwitchCamera />
                Kamera {front ? "depan" : "belakang"}
              </button>
              <p>
                Pastikan seluruh tubuh terlihat.{" "}
                {rules.find((r) => r.ID === draft).Mode === "arms"
                  ? "Tiap lengan dihitung sendiri. "
                  : ""}
                Sesi berhenti saat target tercapai atau setelah{" "}
                {cameraLimit(
                  sets,
                  goal,
                  rules.find((m) => m.ID === draft).Mode === "hold",
                  restSeconds,
                ) / 60}{" "}
                menit termasuk jeda.
              </p>
              <div className="start-bar">
                <AnalysisConsent onStart={startCamera}>
                  <Video />
                  Mulai latihan
                </AnalysisConsent>
              </div>
            </>
          )}
          {panel === "Sinkronisasi" && (
            <SyncForm sync={sync.current} status={status} />
          )}
          {panel === "Profil" && (
            <>
              <label className="field">
                Nama tampilan
                <input
                  value={name}
                  maxLength={32}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <button
                className="green full"
                onClick={async () => {
                  await vault.setItem("name", name.trim() || "Atlet");
                  setName(name.trim() || "Atlet");
                  open("");
                }}
              >
                Simpan
              </button>
              <button
                className="white full"
                onClick={() => dialog("Sinkronisasi")}
              >
                <Cloud />
                Sinkronisasi
              </button>
              <Privacy />
            </>
          )}
          {panel === "Panduan" && (
            <>
              <h3>Rekam dari sudut yang tepat</h3>
              <p>
                Letakkan kamera sejajar pinggul. Rekam dari samping untuk squat,
                deadlift dan plank, atau dari depan untuk curl. Mulai dari
                posisi awal. Jaga semua sendi terlihat.
              </p>
              <p>
                Tekan ikon lapisan sekali untuk simulasi sudut sasaran, dua kali
                untuk repetisi lain terbaik dari sisi yang sama, dan tiga kali
                untuk menonaktifkannya. Garis sasaran hanya ilustrasi geometris.
                Ikon bidik di dekat durasi membuka pengukuran barbel.
              </p>
              <h3>Sudut dan pose 3D</h3>
              <Suspense fallback={<p>Memuat…</p>}>
                <Visual p={frames[peak]?.p || []} ratio={ratio} />
              </Suspense>
              <p>
                Nilai adalah estimasi dari kamera 2D. Titik 3D memakai kedalaman
                relatif model. Hasil belum divalidasi pelatih.
              </p>
              <video
                src="/panduan.mp4"
                playsInline
                controls
                width="100%"
                preload="metadata"
              />
            </>
          )}
          {panel === "Laporan sesi" && (
            <>
              <h3>
                {rule.Name} · {name}
              </h3>
              <div className="summarybody">
                <Ring score={report.Score} />
                <div>
                  <h2>Grade {report.Grade}</h2>
                  <p>
                    {count} {report.Unit} · {time(duration)}
                  </p>
                </div>
              </div>
              <p>
                {report.Visible} dari {frames.length} sampel terdeteksi. Sinyal
                pose {report.Confidence}%.{" "}
                {held
                  ? "Pertahankan posisi."
                  : "Target tempo " + rule.Min + "–" + rule.Max + " dtk."}
              </p>
              {!held && (
                <>
                  <p>
                    {groups(reps, (r) => quality[r.Kind])
                      .map(([key, n]) => key + " " + n)
                      .join(" · ")}
                  </p>
                  {report.Skipped?.length > 0 && (
                    <section>
                      <b>Tidak dihitung ({report.Skipped.length})</b>
                      {groups(report.Skipped, (r) => r.Cue).map(([cue, n]) => (
                        <p key={cue}>
                          {n} × {cue}
                        </p>
                      ))}
                    </section>
                  )}
                </>
              )}
              <SetAnalysis
                report={report}
                replay={(i) => {
                  open("");
                  select(i);
                  start(reps[i].Start, reps[i].End);
                  requestAnimationFrame(() =>
                    box.current?.scrollIntoView({ block: "nearest" }),
                  );
                }}
              />
              {report.Sequence?.length > 0 && (
                <section className="movement-list">
                  <h3>Urutan gerakan</h3>
                  <p>
                    Estimasi otomatis. Ketuk bagian untuk memutar. Skor sesi
                    mengikuti latihan yang dipilih.
                  </p>
                  {report.Sequence.map((part, index) => (
                    <button
                      className="white"
                      key={index}
                      onClick={() => {
                        open("");
                        select(null);
                        start(part.Start, part.End);
                        requestAnimationFrame(() =>
                          box.current?.scrollIntoView({ block: "nearest" }),
                        );
                      }}
                    >
                      <span>
                        {time(part.Start)}–{time(part.End)}
                      </span>
                      <strong>
                        {part.Name} · {part.Count} {part.Unit} · {part.Grade}
                      </strong>
                      <ChevronRight />
                    </button>
                  ))}
                </section>
              )}
              {trace && (
                <section>
                  <h3>Lintasan barbel 2D</h3>
                  <p>{pathSummary}</p>
                </section>
              )}
              <div className="report">
                <div className="coltitles">
                  <span>{held ? "Detik" : "Rep"}</span>
                  <span>Sudut</span>
                  <span>Lutut</span>
                  <span>Badan</span>
                  <span>Durasi</span>
                  <span>Skor</span>
                </div>
                {reps.map((r, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      open("");
                      jump(i);
                    }}
                  >
                    <span>
                      #{i + 1}{" "}
                      {r.Side === "Tubuh" || r.Side === "Tahan" ? "" : r.Side}
                    </span>
                    <span>{degree(r.Angle)}</span>
                    <span>{degree(jointAt(r)?.Knee)}</span>
                    <span>{degree(jointAt(r)?.Back)}</span>
                    <span>{fmt(r.End - r.Start)} dtk</span>
                    <b>
                      {r.Score} {r.Grade}
                    </b>
                    <ChevronRight />
                  </button>
                ))}
              </div>
              <p>
                Sudut utama, lutut, dan kemiringan badan diukur pada puncak
                gerak. Skor estimasi. N/A berarti belum ada gerakan lengkap yang
                terukur.
              </p>
              <button
                className="green full"
                onClick={() =>
                  window.Formlab ? window.Formlab.printReport() : window.print()
                }
              >
                <FileText />
                Cetak / simpan PDF
              </button>
              {src && (
                <button className="white full" onClick={exportMovie}>
                  <Video />
                  Ekspor video beranotasi
                </button>
              )}
            </>
          )}
        </Modal>
      )}
      {(busy !== null || exporting) && (
        <div className="shade">
          <div className="card">
            <h2>
              {exporting
                ? "Merekam anotasi"
                : busy
                  ? "Menganalisis pose"
                  : "Menyiapkan model"}
            </h2>
            <progress value={exporting ? t / duration : busy} />
            <button
              onClick={() => {
                if (exporting) pause();
                else {
                  cancel.current++;
                  window.Formlab?.cancelGallery?.();
                  stopStream();
                  progress(null);
                }
              }}
            >
              {exporting ? "Akhiri rekaman" : "Batalkan"}
            </button>
          </div>
        </div>
      )}
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            className="toast"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            {message.startsWith("Tersimpan") && <Saved />}
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
boot()
  .then(async (rules) => {
    await initJournal();
    return rules;
  })
  .then((rules) => root.render(<App rules={rules} />))
  .catch((e) => root.render(<p>Mesin analisis gagal dimuat. {e.message}</p>));
