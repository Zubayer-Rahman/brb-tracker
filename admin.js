const SB_URL = "https://gxoaqrrtbjfphrkygsug.supabase.co",
  SB_KEY = "sb_publishable_uYFOUzeCTrP8PWIcJh-MvQ_sCbluixJ";
const $ = (i) => document.getElementById(i),
  H = 36e5;
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const fmt = (ms) => {
  const m = Math.floor(ms / 6e4);
  return Math.floor(m / 60) + "h " + (m % 60) + "m";
};
const token = localStorage.getItem("brbToken");
let users = [],
  log = [],
  sel = null,
  off = 0;

async function call(act, target = null, p = {}) {
  const r = await fetch(SB_URL + "/rest/v1/rpc/brb_admin", {
    method: "POST",
    headers: { apikey: SB_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ t: token, act, target, p }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.message || "Server error");
  off = Date.now() - d.now;
  users = d.users;
  log = d.log;
  $("panel").hidden = false;
  render();
}
function calc(u) {
  const now = Date.now() - off;
  const day = (t) =>
    new Date(t - (parseInt(u.shift || "9") - 3) * H).toDateString();
  const days = {};
  let week = 0,
    open = false;
  for (const [a, b] of u.breaks) {
    const len = (b || now) - a;
    const key = day(b ? a : now);
    days[key] = (days[key] || 0) + len;
    if (now - a < 168 * H) week += len;
    if (!b) open = true;
  }
  return {
    open,
    week,
    today: days[day(now)] || 0,
    overDays: Object.values(days).filter((v) => v > H).length,
  };
}
function shown() {
  const q = $("q").value.toLowerCase(),
    f = $("fs").value;
  return users
    .map((u) => ({ ...u, ...calc(u) }))
    .filter(
      (u) =>
        (u.name + " " + u.team + " " + u.manager).toLowerCase().includes(q) &&
        (!f ||
          (f === "out" ? u.open : f === "over" ? u.today > H : u.flags.length)),
    );
}
function render() {
  const all = users.map(calc);
  $("totals").innerHTML = [
    ["Employees", users.length],
    ["On break now", all.filter((c) => c.open).length],
    ["Over limit today", all.filter((c) => c.today > H).length],
    ["Flagged", users.filter((u) => u.flags.length).length],
  ]
    .map(([l, v]) => `<div class="stat"><span>${l}</span><b>${v}</b></div>`)
    .join("");
  $("rows").innerHTML = shown()
    .map(
      (u) =>
        `<tr data-id="${u.id}" class="${u.id === sel ? "sel" : ""}"><td>${esc(u.name)}</td><td>${esc(u.team)}</td><td>${esc(u.manager)}</td><td class="${u.open ? "warn" : ""}">${u.open ? "On break" : "Working"}</td><td class="${u.today > H ? "bad" : ""}">${fmt(u.today)}</td><td>${fmt(u.week)}</td><td>${u.overDays}</td><td>${u.flags.length || ""}</td></tr>`,
    )
    .join("");
  const u = users.find((x) => x.id === sel);
  $("selName").textContent = u
    ? "Manage " + u.name
    : "Click an employee to manage them";
  $("notes").innerHTML = u
    ? u.flags.map((n) => `<li>${esc(n)}</li>`).join("")
    : "";
  $("log").innerHTML = log
    .map(
      (a) =>
        `<li>${new Date(a.at).toLocaleString()}: ${esc(a.by_name)}, ${esc(a.action)}, ${esc(a.target)}</li>`,
    )
    .join("");
}
async function run(act, target, p) {
  try {
    await call(act, target, p);
    $("msg").textContent = act === "data" ? "" : "Done.";
    return true;
  } catch (e) {
    $("msg").textContent = e.message;
    return false;
  }
}
$("rows").onclick = (e) => {
  const row = e.target.closest("tr");
  if (!row) return;
  sel = row.dataset.id;
  $("note").value = $("newpass").value = "";
  render();
};
document.querySelectorAll("[data-act]").forEach(
  (b) =>
    (b.onclick = async () => {
      const act = b.dataset.act,
        u = users.find((x) => x.id === sel);
      if (!u) return ($("msg").textContent = "Choose an employee first.");
      if (
        (act === "remove" || act === "unflag") &&
        !confirm(b.textContent + " for " + u.name + "? This can’t be undone.")
      )
        return;
      if (
        await run(act, sel, { note: $("note").value, pass: $("newpass").value })
      )
        $("note").value = $("newpass").value = "";
    }),
);
$("add").onclick = async () => {
  const ids = [
    "name",
    "pass",
    "team",
    "company",
    "reports",
    "manager",
    "shift",
  ];
  const p = Object.fromEntries(ids.map((k) => [k, $(k).value.trim()]));
  if (Object.values(p).some((v) => !v))
    return ($("msg").textContent = "Fill in every field.");
  if (await run("add", null, p))
    ids.slice(0, 6).forEach((k) => ($(k).value = ""));
};
$("q").oninput = $("fs").onchange = render;
$("csv").onclick = () => {
  const q = (v) => {
    v = String(v);
    if (/^[=+\-@]/.test(v)) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  };
  const rows = [
    [
      "Name",
      "Team",
      "Line manager",
      "Today",
      "Last 7 days",
      "Days over",
      "Flags",
    ],
    ...shown().map((u) => [
      u.name,
      u.team,
      u.manager,
      fmt(u.today),
      fmt(u.week),
      u.overDays,
      u.flags.join("; "),
    ]),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + rows.map((r) => r.map(q).join(",")).join("\n")], {
      type: "text/csv",
    }),
  );
  a.download = "brb-admin.csv";
  a.click();
};
if (!token)
  $("msg").textContent =
    "Log in on the employee screen first, then reopen this page.";
else
  run("data").then(
    (ok) =>
      ok &&
      setInterval(
        () => call("data").catch((e) => ($("msg").textContent = e.message)),
        5000,
      ),
  );
