import Konva from "konva";
import { interpolate } from "shifty";
import { Ease } from "@createjs/tweenjs";
import { pos, degree, download } from "./core";
const bones = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [24, 26],
  [25, 27],
  [26, 28],
  [27, 31],
  [28, 32],
];
function draw(ctx, p, w, h, ghost, level) {
  let color = ghost
    ? "#73eaff"
    : level === "warn"
      ? "#ff9955"
      : level === "frame"
        ? "#79dcff"
        : "#c6ff54";
  ctx.lineWidth = (3 * w) / 920;
  ctx.strokeStyle = color;
  ctx.setLineDash(ghost ? [6, 4] : []);
  ctx.shadowColor = "#17231199";
  ctx.shadowBlur = 4;
  const pts = new Set();
  for (const [a, b] of bones) {
    if (![a, b].every((i) => p[i]?.[2] >= 0.5)) continue;
    ctx.beginPath();
    ctx.moveTo(p[a][0] * w, p[a][1] * h);
    ctx.lineTo(p[b][0] * w, p[b][1] * h);
    ctx.stroke();
    pts.add(a);
    pts.add(b);
  }
  ctx.setLineDash([]);
  for (const i of pts) {
    ctx.fillStyle = color;
    ctx.strokeStyle = "#16211c";
    ctx.lineWidth = (1.6 * w) / 920;
    ctx.beginPath();
    ctx.arc(p[i][0] * w, p[i][1] * h, (5.5 * w) / 920, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
}
export function comparison(frames, report, t) {
  const rep = report.Reps.find((r) => t >= r.Start && t <= r.End);
  if (!rep) return [];
  let best = report.Reps.filter((r) => r.Side === rep.Side && r !== rep).sort(
    (a, b) => b.Score - a.Score,
  )[0];
  if (!best) return [];
  const u = (t - rep.Start) / Math.max(0.01, rep.End - rep.Start);
  const at = interpolate({ t: best.Start }, { t: best.End }, u).t;
  const other = frames[pos(frames, at)].p,
    cur = frames[pos(frames, t)].p;
  if (!cur[23] || !other[23]) return [];
  return other.map(([x, y, v]) => [
    x - other[23][0] + cur[23][0],
    y - other[23][1] + cur[23][1],
    v,
  ]);
}
// Rotate the distal limb about its measured joint using the same angle
// convention as the Go engine. This is a target, not a second measured pose.
function target(opt, w, h) {
  const { frames, t, report, rule } = opt;
  const rep = report.Reps.find((r) => t >= r.Start && t <= r.End);
  if (!rep) return [];
  const idx = pos(frames, t),
    p = frames[idx].p.map((a) => [...a]);
  const joint = rule.Joint;
  const [a, b, c, tail] = {
    elbow: [11, 13, 15, []],
    press: [11, 13, 15, []],
    knee: [23, 25, 27, [31]],
    hip: [11, 23, 25, [27, 31]],
    line: [11, 23, 27, [31]],
    raise: [23, 11, 13, [15]],
    bridge: [11, 23, 25, [27, 31]],
    ankle: [25, 27, 31, []],
  }[joint];
  const reflected = ["raise", "press", "bridge", "ankle"].includes(joint);
  const phase =
    t <= rep.Peak
      ? (t - rep.Start) / Math.max(0.01, rep.Peak - rep.Start)
      : (rep.End - t) / Math.max(0.01, rep.End - rep.Peak);
  const angle =
    rule.Mode === "hold"
      ? rule.Ideal
      : rule.Ready +
        (rule.Ideal - rule.Ready) *
          Ease.sineInOut(Math.max(0, Math.min(1, phase)));
  for (let i of [0, 1]) {
    if (
      rep.Side === (i ? "Kiri" : "Kanan") ||
      ![a, b, c].every((j) => p[j + i]?.[2] >= 0.5)
    )
      continue;
    const anchor = p[b + i];
    const direction = (j) =>
      Math.atan2((p[j + i][1] - anchor[1]) * h, (p[j + i][0] - anchor[0]) * w);
    const start = direction(a),
      end = direction(c);
    const sign = Math.sin(end - start) < 0 ? -1 : 1;
    const delta =
      start + (sign * (reflected ? 180 - angle : angle) * Math.PI) / 180 - end;
    for (let k of [c, ...tail]) {
      const q = p[k + i],
        x = (q[0] - anchor[0]) * w,
        y = (q[1] - anchor[1]) * h;
      q[0] = anchor[0] + (x * Math.cos(delta) - y * Math.sin(delta)) / w;
      q[1] = anchor[1] + (x * Math.sin(delta) + y * Math.cos(delta)) / h;
    }
  }
  return p;
}
export function paint(ctx, opt, w, h) {
  const { frames, report, t, visible, ghost, marks = [], joint } = opt;
  const index = pos(frames, t),
    p = opt.livePoints || frames[index]?.p || [],
    read = report.Readings[index];
  ctx.save();
  if (ghost)
    draw(
      ctx,
      ghost === 1 ? target(opt, w, h) : comparison(frames, report, t),
      w,
      h,
      true,
    );
  if (visible && p.length) {
    draw(ctx, p, w, h, false, report.Coach?.Level);
    if (read?.Valid) {
      let jointIndex = {
        elbow: 13,
        knee: 25,
        hip: 23,
        line: 23,
        ankle: 27,
        raise: 11,
        bridge: 23,
        press: 13,
      }[joint];
      if (read.Right) jointIndex++;
      let a = p[jointIndex];
      if (a) {
        let sign = a[0] > 0.5 ? 1 : -1;
        let x = a[0] * w,
          y = a[1] * h;
        let scale = Math.max(w / 920, h / 920);
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.strokeStyle = "#e2ffae";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(sign * 30, -22);
        ctx.lineTo(sign * 60, -22);
        ctx.stroke();
        ctx.fillStyle = "#152019ee";
        ctx.beginPath();
        ctx.roundRect(sign * 82 - 34, -40, 68, 36, 9);
        ctx.fill();
        ctx.font = "bold 21px sans-serif";
        ctx.fillStyle = "#c6ff54";
        ctx.textAlign = "center";
        ctx.fillText(degree(read.Angle), sign * 82, -15);
      }
    }
  }
  ctx.restore();
  marks.forEach(({ x, y }, i) => {
    ctx.fillStyle = i < 2 ? "#ffe754" : "#00e3ff";
    ctx.beginPath();
    ctx.arc(x * w, y * h, 8, 0, 2 * Math.PI);
    ctx.fill();
    if (i === 1 || i > 2) {
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x * w, y * h);
      ctx.lineTo(marks[i - 1].x * w, marks[i - 1].y * h);
      ctx.stroke();
    }
  });
}
export function createOverlay(div, opts) {
  const stage = new Konva.Stage({ container: div }),
    layer = new Konva.Layer({ listening: false });
  stage.add(layer);
  const shape = new Konva.Shape({
    sceneFunc: (ctx) =>
      paint(ctx._context, opts.current, 920, 920 / opts.current.ratio),
  });
  layer.add(shape);
  function resize() {
    const width = div.clientWidth;
    stage.size({ width, height: width / opts.current.ratio });
    layer.scale({ x: width / 920, y: width / 920 });
    layer.draw();
  }
  const obs = new ResizeObserver(resize);
  obs.observe(div);
  resize();
  return {
    render: () => layer.batchDraw(),
    destroy() {
      obs.disconnect();
      stage.destroy();
    },
  };
}
export async function gif(opt, rep) {
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
  const canvas = document.createElement("canvas"),
    w = (canvas.width = 400),
    h = (canvas.height = Math.round(w / opt.ratio));
  const ctx = canvas.getContext("2d"),
    enc = GIFEncoder();
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = "#17201d";
    ctx.fillRect(0, 0, w, h);
    const t = rep.Start + (rep.End - rep.Start) * Ease.sineInOut(i / 23);
    paint(ctx, { ...opt, t, visible: true, marks: [] }, w, h);
    ctx.fillStyle = "#c6ff54";
    ctx.font = "bold 17px sans-serif";
    ctx.fillText("Formlab   " + rep.Score + " / 100   " + rep.Grade, 14, 25);
    const pixels = ctx.getImageData(0, 0, w, h).data,
      palette = quantize(pixels, 64);
    enc.writeFrame(applyPalette(pixels, palette), w, h, { palette, delay: 75 });
  }
  enc.finish();
  download(new Blob([enc.bytes()], { type: "image/gif" }), "formlab.gif");
}
