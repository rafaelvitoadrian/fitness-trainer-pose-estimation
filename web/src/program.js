export const planKey = "formlab-plan-v1";
export const linkKey = "formlab-plan-link";
export const planLink = () =>
  JSON.parse(localStorage.getItem(linkKey) || "null");
export function setLink(value) {
  if (value) localStorage.setItem(linkKey, JSON.stringify(value));
  else localStorage.removeItem(linkKey);
  window.dispatchEvent(new Event("formlab-plan"));
}
const canonical = (p) =>
  p && JSON.stringify([p.level, p.focus, [...p.days].sort(), p.custom || {}]);
export async function syncProgram(request, signal) {
  const start = localStorage.getItem(linkKey);
  if (!start) return;
  const state = JSON.parse(start),
    snapshot = localStorage.getItem(planKey);
  const current = () =>
    !signal.aborted &&
    localStorage.getItem(linkKey) === start &&
    localStorage.getItem(planKey) === snapshot;
  const remote = await request("/plan");
  if (!current()) return;
  const { plan, revision } = remote;
  if (
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    (revision > 0 &&
      (!plan ||
        !plan.custom ||
        !plan.days?.length ||
        !JSON.parse(
          window.gerakTraining(JSON.stringify({ today: "2000-01-01", plan })),
        )))
  ) {
    throw Error("Program server tidak valid.");
  }
  let next = revision;
  if (plan && canonical(plan) === canonical(snapshot && JSON.parse(snapshot))) {
    // Identical plans can have different weekday selection order.
  } else if (plan && (!snapshot || state.saved === snapshot)) {
    localStorage.setItem(planKey, JSON.stringify(plan));
  } else if (snapshot && (!plan || revision === state.revision)) {
    await request("/plan", "PUT", { revision, plan: JSON.parse(snapshot) });
    if (!current()) return;
    next++;
  } else if (snapshot && plan) {
    setLink({ ...state, conflict: remote });
    return;
  }
  setLink({ revision: next, saved: localStorage.getItem(planKey) });
}
