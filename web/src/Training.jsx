import { vault } from "./vault.js";
import React, { useState, useMemo, useEffect } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Medal,
  SlidersHorizontal,
  Trophy,
  Video,
} from "lucide-react";
import { BodyLog, ProgramSync, Focus } from "./Personal";
import { planLink } from "./program";
import anatomy from "./anatomy.json";
import { store } from "./core";

const focus = ["Seimbang", "Kekuatan", "Daya tahan"];
const level = ["Pemula", "Menengah", "Lanjut"];
const defaults = { focus: 0, level: 0, days: [0, 2, 4], custom: {} };
const key = "formlab-plan-v1";
const pad = (n) => String(n).padStart(2, "0");
const civil = (d) =>
  d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const dateLabel = (s) =>
  new Date(s + "T12:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
function saved() {
  try {
    const plan = JSON.parse(vault.getItem(key));
    if (
      focus[plan?.focus] &&
      level[plan.level] &&
      Array.isArray(plan.days) &&
      plan.days.length &&
      plan.custom
    )
      return plan;
  } catch {}
  return defaults;
}
function Day({ day: d, select, report: r, compact }) {
  return (
    <button
      className={[
        "train-day",
        d.Planned ? "planned" : "",
        d.Sessions ? "active" : "",
      ].join(" ")}
      aria-label={
        dateLabel(d.Date) +
        (d.Planned ? ", terjadwal" : "") +
        ", " +
        d.Sessions +
        " sesi"
      }
      aria-current={r.Today === d.Date ? "date" : undefined}
      aria-pressed={d.Date === r.Selected}
      onClick={() => select(d.Date)}
    >
      {!compact && <span>{d.Label}</span>}
      <b>{d.Number}</b>
      <i />
    </button>
  );
}
function Schedule({
  run,
  status,
  report: r,
  select,
  plan,
  save,
  rules,
  start,
  replay,
  Modal,
}) {
  const [edit, setEdit] = useState(null);
  const [choices, setChoices] = useState(null);
  const weekday = r.Week.findIndex((d) => d.Date === r.Selected);
  const ids = r.Targets?.map((t) => t.ID) || [];
  const custom = plan.custom[weekday];
  const name = (id) => rules.find((m) => m.ID === id)?.Name;
  const saveChoices = async (useDefault) => {
    const changed = { ...plan.custom };
    if (useDefault) delete changed[weekday];
    else changed[weekday] = choices;
    if (await save({ ...plan, custom: changed })) setChoices(null);
  };
  return (
    <>
      <div className="heading row">
        <div>
          <h1>Program latihan</h1>
          <p>
            {focus[plan.focus]} · {level[plan.level]} · {r.Scheduled} hari per
            minggu
          </p>
        </div>
        <div className="actions">
          <button className="white" onClick={() => setEdit(plan)}>
            <SlidersHorizontal />
            Atur program
          </button>
        </div>
      </div>
      <ProgramSync run={run} status={status} />
      <div className="train-grid">
        <div>
          <section className="week-plan">
            <div className="row">
              <strong>{r.WeekLabel}</strong>
              <button onClick={() => select(r.Today)}>Hari ini</button>
            </div>
            <div className="train-seven">
              {r.Week.map((d) => (
                <Day key={d.Date} day={d} select={select} report={r} />
              ))}
            </div>
            <div className="row">
              <small>Hari latihan terpenuhi</small>
              <b>
                {r.Weekly} / {r.Scheduled}
              </b>
            </div>
            <progress value={r.Weekly} max={r.Scheduled || 1} />
          </section>
          <div className="row day-heading">
            <h2>
              {r.Selected === r.Today ? "Hari ini" : r.Week[weekday].Label} ·{" "}
              {r.SelectedLabel}
            </h2>
            {ids.length > 0 && (
              <button onClick={() => setChoices(ids)}>Ubah latihan</button>
            )}
          </div>
          {r.Targets?.length ? (
            <section className="train-paper">
              {r.Selected !== r.Today && (
                <p>Mulai latihan ini sekarang untuk mencatatnya hari ini.</p>
              )}
              {r.Targets.map((t) => (
                <div key={t.ID} className="train-move">
                  <div>
                    <strong>{t.Name}</strong>
                    <div className="goal-line">
                      {t.Sets} × {t.Goal} {t.Unit}
                      {t.Kg > 0 ? " · " + t.Kg + " kg" : ""}
                    </div>
                    <small className={t.Increase ? "up" : ""}>{t.Hint}</small>
                    {t.RecentDays > 0 && (
                      <>
                        <small>
                          Target {t.Adjustment} · {t.RecentDays} hari latihan
                        </small>
                        {t.BaseGoal !== t.Goal && (
                          <button
                            className="white"
                            onClick={() =>
                              start(t.ID, { ...t, Goal: t.BaseGoal })
                            }
                          >
                            Pakai target awal · {t.BaseGoal} {t.Unit}
                          </button>
                        )}
                      </>
                    )}
                    {t.Count > 0 && (
                      <small className="up">
                        Tercatat {t.Count} {t.Unit}
                      </small>
                    )}
                  </div>
                  <button
                    className="dark"
                    aria-label={"Mulai " + t.Name}
                    onClick={() => start(t.ID, t)}
                  >
                    <Video />
                    Mulai
                  </button>
                </div>
              ))}
            </section>
          ) : (
            <section className="train-paper">
              <h2>Hari pemulihan</h2>
              <p>
                Istirahat sesuai kebutuhan. Jadwal berikutnya pada{" "}
                {dateLabel(r.NextDay)}.
              </p>
              <button className="green" onClick={() => select(r.NextDay)}>
                Lihat latihan berikutnya <ChevronRight />
              </button>
            </section>
          )}
        </div>
        <aside className="train-paper">
          <div className="row calendar-head">
            <button
              aria-label="Bulan sebelumnya"
              onClick={() => select(r.PreviousMonth)}
            >
              <ChevronLeft />
            </button>
            <h2>{r.MonthLabel}</h2>
            <button
              aria-label="Bulan berikutnya"
              onClick={() => select(r.NextMonth)}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="train-seven calendar">
            {r.Week.map((d) => (
              <span key={d.Label}>{d.Label}</span>
            ))}
            {Array.from({ length: r.Offset }, (_, i) => (
              <div key={i} />
            ))}
            {r.Month.map((d) => (
              <Day key={d.Date} day={d} select={select} report={r} compact />
            ))}
          </div>
          <div className="train-legend">
            <span>Jadwal rutin</span>
            <span>Ada sesi</span>
          </div>
          <h3>Sesi · {r.SelectedLabel}</h3>
          {r.Activity?.length ? (
            r.Activity.map((row) => (
              <button
                key={row.ID}
                className="row record-link"
                onClick={() => replay(row.ID)}
              >
                {name(row.Exercise)} · {row.Count}{" "}
                {rules.find((m) => m.ID === row.Exercise)?.Mode === "hold"
                  ? "dtk"
                  : "rep"}
                <ArrowUpRight />
              </button>
            ))
          ) : (
            <p>Belum ada sesi dengan repetisi atau waktu tahan yang valid.</p>
          )}
        </aside>
      </div>
      {edit && (
        <Modal title="Atur program" close={() => setEdit(null)}>
          {[
            ["Fokus", "focus", focus],
            ["Tingkat", "level", level],
          ].map(([label, k, list]) => (
            <label className="field" key={k}>
              {label}
              <select
                value={edit[k]}
                onChange={(e) =>
                  setEdit({ ...edit, [k]: Number(e.target.value) })
                }
              >
                {list.map((v, i) => (
                  <option key={v} value={i}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <b>Hari latihan</b>
          <div className="train-seven edit-days">
            {r.Week.map((d, i) => {
              let on = edit.days.includes(i);
              return (
                <button
                  aria-pressed={on}
                  key={i}
                  onClick={() =>
                    setEdit({
                      ...edit,
                      days: on
                        ? edit.days.filter((x) => x !== i)
                        : [...edit.days, i],
                    })
                  }
                >
                  {d.Label}
                </button>
              );
            })}
          </div>
          <p>
            Pilih minimal satu hari. Sisakan waktu pemulihan. Pilihan latihan
            khusus tetap berlaku saat fokus berubah. Jadwal tersimpan lokal dan
            dapat disinkronkan jika diaktifkan.
          </p>
          <button
            disabled={!edit.days.length}
            className="green full"
            onClick={async () => (await save(edit)) && setEdit(null)}
          >
            Simpan program
          </button>
        </Modal>
      )}
      {choices && (
        <Modal
          title={"Latihan setiap " + r.Week[weekday].Label}
          close={() => setChoices(null)}
        >
          <p>Pilih 1–6 gerakan sesuai urutan latihan.</p>
          <div className="move-options">
            {rules.map((m) => {
              const i = choices.indexOf(m.ID);
              return (
                <button
                  key={m.ID}
                  className="row"
                  aria-pressed={i >= 0}
                  disabled={i < 0 && choices.length >= 6}
                  onClick={() =>
                    setChoices(
                      i >= 0
                        ? choices.filter((x) => x !== m.ID)
                        : [...choices, m.ID],
                    )
                  }
                >
                  {m.Name}
                  <b>{i >= 0 ? i + 1 : "+"}</b>
                </button>
              );
            })}
          </div>
          <button
            className="green full"
            disabled={!choices.length}
            onClick={() => saveChoices(false)}
          >
            Simpan latihan
          </button>
          {custom && (
            <button className="white full" onClick={() => saveChoices(true)}>
              Gunakan susunan otomatis
            </button>
          )}
        </Modal>
      )}
    </>
  );
}
const colors = ["#374e48", "#517954", "#8abd51", "#c1fa50"];
function MuscleMap({ groups, rules, pick, selected }) {
  const [group, choose] = useState("quads");
  const max = Math.max(...groups.map((g) => g.Sessions), 1);
  const shade = (g) => colors[Math.ceil((3 * g.Sessions) / max)];
  const active = groups.find((g) => g.ID === group);
  return (
    <section className="train-paper map-panel">
      <h2>Peta otot</h2>
      <p>
        Jumlah sesi yang melibatkan tiap kelompok otot. Makin terang, makin
        sering dilatih.
      </p>
      <div className="map-art">
        {["front", "back"].map((side) => (
          <figure key={side}>
            <svg viewBox="0 0 120 278" aria-hidden="true">
              <path
                d={anatomy.base}
                fill="#2c403b"
                stroke="#6b8178"
                strokeWidth=".65"
              />
              {Object.entries({ ...anatomy.both, ...anatomy[side] }).map(
                ([id, path]) => {
                  const g = groups.find((g) => g.ID === id);
                  return (
                    <g
                      key={id}
                      fill={shade(g)}
                      stroke={id === group ? "#fff" : "#162822"}
                      strokeWidth={id === group ? 1.5 : 0.7}
                      onClick={() => choose(id)}
                    >
                      <title>
                        {g.Name} · {g.Sessions} sesi
                      </title>
                      <path d={path} />
                      <path d={path} transform="translate(120 0) scale(-1 1)" />
                    </g>
                  );
                },
              )}
            </svg>
            <figcaption>{side === "front" ? "Depan" : "Belakang"}</figcaption>
          </figure>
        ))}
      </div>
      <div className="group-options">
        {groups.map((g) => (
          <button
            key={g.ID}
            aria-pressed={group === g.ID}
            onClick={() => choose(g.ID)}
          >
            <i style={{ background: shade(g) }} />
            {g.Name} · {g.Sessions}
          </button>
        ))}
      </div>
      <h3>
        {active.Name} · {active.Sessions} sesi
      </h3>
      <p>Pilih gerakan untuk melihat teknik dan rekor.</p>
      <div className="group-options">
        {active.Moves.map((id) => (
          <button
            key={id}
            aria-pressed={id === selected}
            onClick={() => pick(id)}
          >
            {rules.find((m) => m.ID === id)?.Name}
          </button>
        ))}
      </div>
      <p>
        Perkiraan berdasarkan jenis latihan. Satu sesi dapat melibatkan beberapa
        otot.
      </p>
    </section>
  );
}
function Progress({ Modal, report: r, choose, range, rules, replay }) {
  const pick = (id) => {
    choose(id);
    document.getElementById("technique")?.scrollIntoView({ block: "start" });
  };
  const score = r.Comparison?.[0];
  const delta = (v) =>
    v.Current == null || v.Previous == null
      ? "—"
      : (v.Current > v.Previous ? "+" : "") + (v.Current - v.Previous);
  return (
    <>
      <div className="heading row">
        <div>
          <h1>Progres latihan</h1>
          <p>Sesi pribadi · Tanpa video contoh</p>
        </div>
        <div className="period">
          {[7, 28, 90].map((n) => (
            <button
              key={n}
              aria-pressed={n === r.Window}
              onClick={() => range(n)}
            >
              {n} hari
            </button>
          ))}
        </div>
      </div>
      <div className="train-grid">
        <div>
          <section className="week-plan streak">
            <div>
              <Flame />
              <strong>{r.Streak} hari</strong>
              <small>Beruntun</small>
            </div>
            <div>
              <Trophy />
              <strong>{r.Best} hari</strong>
              <small>Terpanjang</small>
            </div>
            <div>
              <Check />
              <strong>{r.Total} sesi</strong>
              <small>Sepanjang waktu</small>
            </div>
          </section>
          <section id="technique" className="train-paper">
            <h2>Perbandingan teknik</h2>
            <label className="field">
              Gerakan
              <select
                value={r.Exercise}
                onChange={(e) => choose(e.target.value)}
              >
                {rules.map((m) => (
                  <option key={m.ID} value={m.ID}>
                    {m.Name}
                  </option>
                ))}
              </select>
            </label>
            <Focus coach={r.Coach} />
            <p>
              Kini · {r.CurrentLabel} · {r.CurrentCount} sesi
              <br />
              Lalu · {r.PreviousLabel} · {r.PreviousCount} sesi
            </p>
            {score ? (
              <table className="tech">
                <thead>
                  <tr>
                    <th>Rerata</th>
                    <th>Lalu</th>
                    <th>Kini</th>
                    <th>Selisih</th>
                  </tr>
                </thead>
                <tbody>
                  {r.Comparison.map((v) => (
                    <tr key={v.Name}>
                      <th>{v.Name}</th>
                      <td>{v.Previous ?? "—"}</td>
                      <td>{v.Current ?? "—"}</td>
                      <td>{delta(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>Belum ada nilai dalam dua periode ini.</p>
            )}
            <small>
              Setiap sesi memiliki bobot sama. Tanda — berarti data belum
              tersedia.
            </small>
            <h3>Rekor pribadi · Semua waktu</h3>
            {r.Records?.length ? (
              r.Records.map((v) => (
                <button
                  key={v.Name}
                  className="row record-link"
                  onClick={() => replay(v.ID)}
                >
                  <div>
                    {v.Name}
                    <small>{dateLabel(v.Day)}</small>
                  </div>
                  <strong>
                    {v.Value}{" "}
                    {v.Name === "Terbanyak"
                      ? r.Unit
                      : v.Name === "Beban tertinggi"
                        ? "kg"
                        : "/ 100"}{" "}
                    <ArrowUpRight />
                  </strong>
                </button>
              ))
            ) : (
              <p>Selesaikan satu sesi gerakan ini untuk mencatat rekor.</p>
            )}
          </section>
          <BodyLog today={r.Today} Modal={Modal} />
          <section className="train-paper">
            <h2>
              Pencapaian · {r.Badges.filter((b) => b.Earned).length}/
              {r.Badges.length}
            </h2>
            <div className="badges">
              {r.Badges.map((b) => (
                <div key={b.Title} className={b.Earned ? "won" : ""}>
                  <Medal />
                  <div>
                    <b>{b.Title}</b>
                    <small>
                      {b.Earned ? "Diraih · " : ""}
                      {b.Detail}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
        <MuscleMap
          groups={r.Groups}
          rules={rules}
          pick={pick}
          selected={r.Exercise}
        />
      </div>
    </>
  );
}
export function Training({
  run,
  status,
  page,
  history,
  rules,
  start,
  reset,
  Modal,
  toast,
}) {
  const [plan, update] = useState(saved),
    [selected, select] = useState(""),
    [exercise, choose] = useState(""),
    [windowDays, range] = useState(28);
  const [today, tick] = useState(() => civil(new Date()));
  useEffect(() => {
    const id = setInterval(() => tick(civil(new Date())), 30000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const receive = () => update(saved());
    window.addEventListener("formlab-plan", receive);
    window.addEventListener("storage", receive);
    return () => {
      window.removeEventListener("formlab-plan", receive);
      window.removeEventListener("storage", receive);
    };
  }, []);
  const report = useMemo(
    () =>
      JSON.parse(
        window.gerakTraining(
          JSON.stringify({
            plan,
            today,
            selected,
            exercise,
            window: windowDays,
            rows: history.map((row) => ({
              ...row,
              day: civil(new Date(row.date)),
            })),
          }),
        ),
      ),
    [today, selected, exercise, history, plan, windowDays],
  );
  const replay = async (id) => {
    try {
      const session = await store("get", id);
      if (!session || session.deleted) throw Error();
      reset(session);
    } catch {
      toast("Sesi tidak tersedia.");
    }
  };
  async function save(p) {
    try {
      await vault.setItem(key, JSON.stringify(p));
      update(p);
      if (planLink()) run();
      return true;
    } catch {
      toast("Program gagal disimpan di perangkat ini.");
      return false;
    }
  }
  if (!report) return <p>Data latihan tidak dapat dibaca. Periksa riwayat.</p>;
  return (
    <div className="training">
      {page === "Program" ? (
        <Schedule
          {...{
            plan,
            save,
            select,
            rules,
            report,
            start,
            replay,
            Modal,
            run,
            status,
          }}
        />
      ) : (
        <Progress {...{ Modal, report, rules, choose, replay }} range={range} />
      )}
    </div>
  );
}
