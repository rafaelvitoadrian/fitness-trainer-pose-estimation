// Silent, frame-addressed onboarding. Reuse only with the bundled example.
import React from "react";
import {
  AbsoluteFill,
  Composition,
  Sequence,
  registerRoot,
  useCurrentFrame,
  interpolate,
} from "remotion";
import { easeInOutSine } from "@motion-canvas/core/lib/tweening/timingFunctions";
import frames from "../web/src/sample.json";
function MotionStudy() {
  const f = useCurrentFrame(),
    at = (f / 24) * 10,
    first = frames[Math.floor(at)].p,
    next = frames[Math.ceil(at)].p;
  const point = (i) =>
    [0, 1].map(
      (d) => easeInOutSine(at % 1, first[i][d], next[i][d]) * (d ? 550 : 910),
    );
  return (
    <svg
      width="910"
      height="550"
      style={{ position: "absolute", left: 298, top: -15 }}
    >
      {[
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
      ].map(([a, b]) => (
        <line
          key={a + "-" + b}
          x1={point(a)[0]}
          y1={point(a)[1]}
          x2={point(b)[0]}
          y2={point(b)[1]}
          stroke="#a3bbad"
          strokeWidth="7"
          strokeLinecap="round"
        />
      ))}
      {[11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].map((i) => (
        <circle
          key={i}
          cx={point(i)[0]}
          cy={point(i)[1]}
          r="9"
          fill="#c1fa50"
        />
      ))}
      <circle cx={point(0)[0]} cy={point(0)[1]} r="22" fill="#c1fa50" />
    </svg>
  );
}
function Step({ step, children, tip }) {
  const f = useCurrentFrame();
  const v = interpolate(f, [0, 9, 83, 95], [0, 1, 1, 0], {
    extrapolateRight: "clamp",
  });
  return (
    <div
      style={{
        position: "absolute",
        top: 95,
        left: 54,
        width: 515,
        fontFamily: "sans-serif",
        opacity: v,
        transform: "translateY(" + 15 * (1 - v) + "px)",
      }}
    >
      <b style={{ color: "#c1fa50", fontSize: 25 }}>FORMLAB　/　{step}</b>
      <h1
        style={{
          fontSize: 55,
          lineHeight: 1.06,
          letterSpacing: -2,
          margin: "32px 0",
        }}
      >
        {children}
      </h1>
      <div style={{ fontSize: 26, color: "#cfdbd2", lineHeight: 1.35 }}>
        {tip}
      </div>
    </div>
  );
}
function Guide() {
  return (
    <AbsoluteFill style={{ background: "#17201b", color: "white" }}>
      <MotionStudy />
      <Sequence from={0} durationInFrames={96} name="Posisi kamera">
        <Step
          step="01"
          tip="Letakkan kamera setinggi pinggul. Pastikan kedua kaki terlihat."
        >
          Masukkan seluruh tubuh dalam layar.
        </Step>
      </Sequence>
      <Sequence from={96} durationInFrames={96} name="Siklus gerakan">
        <Step
          step="02"
          tip="Untuk curl, gerakkan satu lengan secara terkontrol. Setiap sisi dihitung terpisah."
        >
          Kembali ke posisi awal tiap repetisi.
        </Step>
      </Sequence>
    </AbsoluteFill>
  );
}
registerRoot(() => (
  <Composition
    id="Formlab"
    component={Guide}
    width={960}
    height={540}
    fps={24}
    durationInFrames={192}
  />
));
