import React, { useEffect, useRef, useState } from "react";
import Two from "two.js";

export default function Visual({ p, ratio }) {
  const ref = useRef();
  const [turn, set] = useState(25);
  useEffect(() => {
    const node = ref.current,
      two = new Two({ width: 300, height: 100 }).appendTo(node);
    const a = two.makePath(34, 21, 108, 78, 182, 21, true);
    a.noFill();
    a.stroke = "#27342b";
    a.linewidth = 5;
    const arc = two.makeArcSegment(108, 78, 32, 35, -2.48, -0.66);
    arc.fill = "#8dc434";
    arc.noStroke();
    for (const [x, y] of [
      [34, 21],
      [108, 78],
      [182, 21],
    ]) {
      let joint = two.makeCircle(x, y, 7);
      joint.fill = "#a8e340";
      joint.stroke = "#314132";
      joint.linewidth = 2;
    }
    two.makeText("105°", 246, 48, { size: 24, weight: 700 });
    two.update();
    return () => {
      two.clear();
      node.replaceChildren();
    };
  }, []);
  // Rotate on the vertical axis before projecting to the guide plane.
  const rad = (turn * Math.PI) / 180;
  const points = p
    .flatMap(([x, y, v, z = 0], i) => {
      if (!(v > 0.49) || i < 11) return [];
      const dx = (x - 0.5) * 181 * ratio,
        dz = -z * 110;
      const depth = dz * Math.cos(rad) - dx * Math.sin(rad);
      const scale = 480 / Math.max(240, 480 - depth);
      return [
        {
          i,
          x: 150 + (dx * Math.cos(rad) + dz * Math.sin(rad)) * scale,
          y: 115 + (y - 0.55) * 181 * scale,
          depth,
          scale,
        },
      ];
    })
    .sort((a, b) => a.depth - b.depth);
  const byId = new Map(points.map((j) => [j.i, j]));
  return (
    <>
      <div className="angle-guide" ref={ref} />
      <p>
        Sudut sendi diukur dari tiga titik. Kemiringan punggung memakai garis
        bahu–pinggul terhadap vertikal. Putar titik pose di bawah untuk melihat
        perkiraan kedalaman.
      </p>
      <div className="space">
        <svg
          viewBox="0 0 300 230"
          width="100%"
          height="230"
          role="img"
          aria-label="Proyeksi pose dari samping dan depan"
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
            [25, 27],
            [24, 26],
            [26, 28],
            [27, 31],
            [28, 32],
          ].map(([i, j]) => {
            const a = byId.get(i),
              b = byId.get(j);
            return (
              a &&
              b && (
                <line
                  key={i + "-" + j}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="#99af8e"
                  strokeWidth="2"
                />
              )
            );
          })}
          {points.map((j) => (
            <circle
              key={j.i}
              cx={j.x}
              cy={j.y}
              r={3.5 * j.scale}
              fill="#bcf853"
              stroke="#314132"
            />
          ))}
        </svg>
      </div>
      <input
        type="range"
        aria-label="Rotasi 3D"
        min="-90"
        max="90"
        value={turn}
        onChange={(e) => set(+e.target.value)}
      />
    </>
  );
}
