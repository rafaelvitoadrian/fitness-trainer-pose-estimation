import React, { useState } from "react";
import { degree } from "./core";
import "./sets.css";

function signed(n) {
  return (n > 0 ? "+" : "") + n;
}
export function SetAnalysis({ report, replay }) {
  const [index, choose] = useState(0);
  const sets = report.Sets || [];
  const set = sets[index];
  if (!set) return null;
  const held = report.Unit === "dtk";
  return (
    <section className="set-analysis" aria-label="Analisis set">
      <h3>Analisis set</h3>
      {sets.length > 1 && (
        <div className="set-tabs">
          {sets.map((row, i) => (
            <button
              key={row.Set}
              aria-pressed={i === index}
              onClick={() => choose(i)}
            >
              Set {row.Set}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        <b>
          Set {set.Set} · {set.Count} {report.Unit} · {set.Score} {set.Grade}
        </b>
        {set.Tracks.map(
          ({ Side, Score, Count, Arc, Seconds, Speed, Change }) => (
            <div className="set-track" key={Side}>
              <strong>
                {Side} · {Count} {report.Unit} · Skor {Score}
              </strong>
              {!held && (
                <>
                  <div className="set-arc" aria-hidden>
                    <div
                      style={{ width: Math.min(100, (100 * Arc) / 180) + "%" }}
                    />
                  </div>
                  <p>
                    Rentang {degree(Arc)} ·{" "}
                    {Seconds.toFixed(1).replace(".", ",")} dtk ·{" "}
                    {Math.round(Speed)}°/dtk
                  </p>
                </>
              )}
              {Change && (
                <p>
                  3 akhir vs 3 awal · Skor {signed(Change.Score)}
                  {!held && (
                    <>
                      {" "}
                      · Laju {signed(Change.Speed)}% · Rentang{" "}
                      {signed(Math.round(Change.Arc))}°
                    </>
                  )}
                </p>
              )}
            </div>
          ),
        )}
        {set.Gap != null && (
          <p>
            {set.Tracks.length === 2 ? "Selisih rentang" : "Selisih sudut"} kiri
            dan kanan {degree(set.Gap)}
          </p>
        )}
        {set.Reliable > 0 && (
          <p>
            {!held && "Median gerak. "}Perbandingan memakai sinyal minimal 80%.
            Tren perlu 6 {report.Unit} berurutan per sisi.
          </p>
        )}
        <strong className="set-focus">{set.Focus}</strong>
      </div>
      {set.Review > 0 && (
        <div className="set-replay">
          <button onClick={() => replay(set.Review - 1)}>
            Tinjau #{set.Review}
          </button>
          {set.Reference > 0 && (
            <button onClick={() => replay(set.Reference - 1)}>
              Acuan #{set.Reference}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
