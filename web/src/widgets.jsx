import React, { useEffect, useRef, useState } from "react";
import { animate } from "animejs";
import Ola from "ola";
import { degree } from "./core";
import { ChevronDown } from "lucide-react";

export function Ring({ score, grade }) {
  const ref = useRef();
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = animate(ref.current, {
      strokeDashoffset: [314, 314 - 3.14 * (score || 0)],
      duration: 750,
      ease: "outCubic",
    });
    return () => a.cancel();
  }, [score]);
  return (
    <div className="ring">
      <svg viewBox="0 0 112 112">
        <circle cx="56" cy="56" r="50" />
        <circle
          ref={ref}
          cx="56"
          cy="56"
          r="50"
          strokeDasharray="314"
          strokeDashoffset={314 - 3.14 * (score || 0)}
        />
      </svg>
      <strong>{score ?? "—"}</strong>
      <small>/ 100</small>
    </div>
  );
}
export function Graph({ rows, index, seek }) {
  const [kind, set] = useState("Elbow");
  const line = useRef();
  useEffect(() => {
    const cursor = Ola({ x: 0 }, 85);
    const graph = line.current;
    let af;
    let last;
    function frame() {
      if (graph.dataset.x !== last) {
        last = graph.dataset.x;
        cursor.set({ x: Number(last) });
      }
      graph.style.left = cursor.x + "%";
      af = requestAnimationFrame(frame);
    }
    frame();
    return () => cancelAnimationFrame(af);
  }, []);
  let d = "",
    pen = false;
  rows.forEach((v, i) => {
    if (!v.Valid || v[kind] < 0) {
      pen = false;
      return;
    }
    d +=
      (pen ? "L" : "M") +
      ((i * 400) / Math.max(1, rows.length - 1)).toFixed(1) +
      " " +
      (76 - v[kind] * 0.39).toFixed(2);
    pen = true;
  });
  return (
    <div className="graph">
      <div className="row">
        <label>
          Sudut{" "}
          <select
            value={kind}
            onChange={(e) => set(e.target.value)}
            aria-label="Pilih sudut"
          >
            <option value="Elbow">siku</option>
            <option value="Knee">lutut</option>
            <option value="Back">punggung</option>
          </select>
          <ChevronDown size={14} />
        </label>
        <b>{rows[index]?.Valid ? degree(rows[index][kind]) : "—"}</b>
      </div>
      <div
        className="curve"
        onClick={(e) =>
          seek(
            (e.clientX - e.currentTarget.getBoundingClientRect().left) /
              e.currentTarget.clientWidth,
          )
        }
      >
        <svg viewBox="0 0 400 80" preserveAspectRatio="none">
          <defs>
            <linearGradient id="fill" x2="0" y2="1">
              <stop stopColor="#91d331" stopOpacity=".4" />
              <stop offset="1" stopColor="#93cd49" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {[9, 39, 73].map((v) => (
            <path
              key={v}
              d={"M0 " + v + "H400"}
              stroke="#dfe4dd"
              strokeDasharray="4 4"
            />
          ))}
          {d && (
            <>
              <path fill="url(#fill)" d={d + " L400 80H0Z"} />
              <path
                fill="none"
                stroke="#6daa1e"
                strokeWidth="2"
                strokeLinejoin="round"
                d={d}
              />
            </>
          )}
        </svg>
        <i ref={line} data-x={(100 * index) / Math.max(1, rows.length - 1)} />
      </div>
    </div>
  );
}
export function Saved() {
  const ref = useRef();
  useEffect(() => {
    let a,
      cancel = false;
    import("lottie-web/build/player/lottie_light").then(({ default: L }) => {
      if (cancel) return;
      a = L.loadAnimation({
        container: ref.current,
        renderer: "svg",
        loop: false,
        animationData: {
          v: "5.9.0",
          fr: 30,
          ip: 0,
          op: 30,
          w: 64,
          h: 64,
          layers: [
            {
              ty: 4,
              ind: 1,
              sr: 1,
              ip: 0,
              op: 30,
              st: 0,
              ks: {
                o: { k: 100 },
                p: { k: [0, 0, 0] },
                a: { k: [0, 0, 0] },
                s: { k: [100, 100, 100] },
                r: { k: 0 },
              },
              shapes: [
                {
                  ty: "sh",
                  ks: {
                    k: {
                      i: [
                        [0, 0],
                        [0, 0],
                        [0, 0],
                      ],
                      o: [
                        [0, 0],
                        [0, 0],
                        [0, 0],
                      ],
                      v: [
                        [9, 34],
                        [25, 48],
                        [55, 15],
                      ],
                      c: false,
                    },
                  },
                },
                {
                  ty: "st",
                  c: { k: [0.76, 0.98, 0.32, 1] },
                  o: { k: 100 },
                  w: { k: 7 },
                  lc: 2,
                  lj: 2,
                },
                {
                  ty: "tm",
                  s: { k: 0 },
                  e: {
                    a: 1,
                    k: [
                      {
                        t: 0,
                        s: [0],
                        e: [100],
                        i: { x: [0.4], y: [1] },
                        o: { x: [0.2], y: [0] },
                      },
                      { t: 16, s: [100] },
                    ],
                  },
                  o: { k: 0 },
                  m: 1,
                },
              ],
            },
          ],
        },
      });
    });
    return () => {
      cancel = true;
      a?.destroy();
    };
  }, []);
  return <span ref={ref} style={{ width: 23, height: 23 }} />;
}
