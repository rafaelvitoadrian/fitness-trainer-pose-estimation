import React, { useEffect, useRef, useState } from "react";
import Two from "two.js";
import "lume";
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
  return (
    <>
      <div className="angle-guide" ref={ref} />
      <p>
        Sudut sendi diukur dari tiga titik. Kemiringan punggung memakai garis
        bahu–pinggul terhadap vertikal. Putar titik pose di bawah untuk melihat
        perkiraan kedalaman.
      </p>
      <div className="space">
        <lume-scene
          webgl="true"
          size-mode="proportional proportional"
          size="1 1"
          style={{ width: "100%", height: "230px", display: "block" }}
        >
          <lume-node align-point="0.5 0.5 0.5" rotation={"0 " + turn + " 0"}>
            {p.map(([x, y, v, z], i) =>
              v > 0.49 && i >= 11 ? (
                <lume-sphere
                  key={i}
                  size="7 7 7"
                  color="#bcf853"
                  has="basic-material"
                  position={[
                    (x - 0.5) * 181 * ratio,
                    (y - 0.61) * 181,
                    -(z || 0) * 110,
                  ].join(" ")}
                />
              ) : null,
            )}
          </lume-node>
        </lume-scene>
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
