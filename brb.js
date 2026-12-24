const $ = (i) => document.getElementById(i),
  LIMIT = 36e5,
  H = 36e5;
let dl,
  people = {},
  me = null,
  signing = false,
  busy = false,
  loaded = false,
  isAdmin = false;
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const fmt = (ms) => {
  const s = Math.floor(Math.max(0, ms) / 1000),
    p = (n) => String(n).padStart(2, "0");
  return (
    (s >= 3600 ? Math.floor(s / 3600) + ":" : "") +
    p(Math.floor(s / 60) % 60) +
    ":" +
    p(s % 60)
  );
};
const clock = (t) =>
  new Date(t).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
const say = (t) => {
  $("msg").textContent = t;
};
const store = {
  get() {
    try {
      return localStorage.getItem("brbToken");
    } catch (e) {
      return null;
    }
  },
  set(v) {
    try {
      v
        ? localStorage.setItem("brbToken", v)
        : localStorage.removeItem("brbToken");
    } catch (e) {}
  },
};
// PASTE YOUR TWO SUPABASE VALUES HERE
const SB_URL = "https://gxoaqrrtbjfphrkygsug.supabase.co",
  SB_KEY = "sb_publishable_uYFOUzeCTrP8PWIcJh-MvQ_sCbluixJ";
async function rpc(fn, args) {
  const r = await fetch(SB_URL + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: { apikey: SB_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const t = await r.text(),
    d = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(d?.message || "Server error");
  return d;
}
let token = store.get();
function drop() {
  token = null;
  me = null;
  people = {};
  store.set(null);
  render();
}
async function refresh() {
  loaded = true;
  if (!token) {
    render();
    return;
  }
  const t = token;
  try {
    const d = await rpc("brb_board", { t });
    if (t !== token) return;
    const off = Date.now() - d.now;
    for (const u of Object.values(d.users))
      u.breaks = u.breaks.map((b) => [b[0] + off, b[1] ? b[1] + off : 0]);
    people = d.users;
    me = d.me;
    isAdmin = d.admin;
    say("");
    teams();
    victims();
    render();
  } catch (e) {
    if (/log in again/.test(e.message)) drop();
    say("Can’t update: " + e.message);
  }
}
// A work day runs from 3 hours before shift start, so night shifts stay together
const day = (t, u) =>
  new Date(t - (parseInt(u.shift || "9") - 3) * H).toDateString();
function calc(u) {
  const now = Date.now(),
    all = u.breaks || [],
    open = all.find((b) => !b[1]);
  const today = all.filter((b) => !b[1] || day(b[0], u) === day(now, u)),
    len = today.map((b) => (b[1] || now) - b[0]),
    total = len.reduce((a, b) => a + b, 0);
  const week = all
    .filter((b) => now - b[0] < 7 * 24 * H)
    .reduce((a, b) => a + (b[1] || now) - b[0], 0);
  return {
    open,
    today,
    total,
    week,
    cur: open ? now - open[0] : 0,
    left: Math.max(0, LIMIT - total),
    over: Math.max(0, total - LIMIT),
    n: len.length,
    max: Math.max(0, ...len),
    avg: len.length ? total / len.length : 0,
  };
}
const stat = (l, v, c = "") =>
  `<div class="stat"><span>${l}</span><b class="${c}">${v}</b></div>`;
const tone = (c) => (c.over ? "bad" : c.total >= 50 * 6e4 ? "warn" : "");
const list = () =>
  Object.values(people).sort((a, b) => a.name.localeCompare(b.name));
function shown() {
  const q = $("q").value.toLowerCase(),
    t = $("ft").value,
    s = $("fs").value;
  return list().filter((u) => {
    const c = calc(u);
    return (
      (u.name + " " + u.manager).toLowerCase().includes(q) &&
      (!t || u.team === t) &&
      (!s || (s === "out" ? c.open : c.over))
    );
  });
}
function render() {
  const u = people[me];
  $("admin").hidden = !u || !isAdmin;
  $("auth").hidden = !loaded || !!u;
  $("app").hidden = !u;
  $("out").hidden = !u;
  $("who").textContent = u ? u.name : "";
  if (!u) return;
  const c = calc(u);
  $("state").textContent = c.open
    ? "You’re on break, " + fmt(c.cur)
    : "You’re working";
  $("brb").disabled = busy || !!c.open;
  $("back").disabled = busy || !c.open;
  $("bar").value = c.total / 6e4;
  $("mine").innerHTML =
    stat("Total today", fmt(c.total), tone(c)) +
    stat("Time left", fmt(c.left)) +
    stat("Over limit", fmt(c.over), c.over ? "bad" : "") +
    stat("Breaks taken", c.n) +
    stat("Longest", fmt(c.max)) +
    stat("Average", fmt(c.avg)) +
    stat("Last 7 days", fmt(c.week));
  $("log").innerHTML = c.today.length
    ? "<table><tr><th>Out</th><th>Back</th><th>Duration</th></tr>" +
      c.today
        .map(
          (b) =>
            `<tr><td>${clock(b[0])}</td><td>${b[1] ? clock(b[1]) : "On break"}</td><td>${fmt((b[1] || Date.now()) - b[0])}</td></tr>`,
        )
        .join("") +
      "</table>"
    : '<p class="mut">No breaks yet today. Press BRB when you step away.</p>';
  const s = shown(),
    cs = s.map(calc),
    sum = cs.reduce((a, x) => a + x.total, 0);
  $("totals").innerHTML =
    stat("People", s.length) +
    stat("On break now", cs.filter((x) => x.open).length) +
    stat("Over limit", cs.filter((x) => x.over).length) +
    stat("Combined today", fmt(sum)) +
    stat("Average per person", fmt(s.length ? sum / s.length : 0));
  $("rows").innerHTML = s
    .map((p, i) => {
      const x = cs[i];
      return `<tr><td>${esc(p.name)}</td><td class="${x.open ? "warn" : ""}">${x.open ? "On break since " + clock(x.open[0]) : "Working"}</td><td>${x.open ? fmt(x.cur) : ""}</td><td class="${tone(x)}">${fmt(x.total)}</td><td>${fmt(x.left)}</td><td class="bad">${x.over ? fmt(x.over) : ""}</td><td>${x.n}</td><td>${fmt(x.max)}</td><td>${fmt(x.avg)}</td><td>${fmt(x.week)}</td>${[p.team, p.company, p.reports, p.manager].map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`;
    })
    .join("");
}
function teams() {
  const v = $("ft").value;
  $("ft").innerHTML =
    '<option value="">All teams</option>' +
    [...new Set(list().map((u) => u.team))]
      .map((t) => `<option>${esc(t)}</option>`)
      .join("");
  $("ft").value = v;
}
// Rebuilt only when the list changes, so an open dropdown stays open
let victimList = "";
function victims() {
  const html =
    '<option value="">Choose a user to remove</option>' +
    Object.entries(people)
      .filter(([, u]) => !u.admin)
      .sort((a, b) => a[1].name.localeCompare(b[1].name))
      .map(
        ([id, u]) =>
          `<option value="${id}">${esc(u.name)} (${esc(u.team)})</option>`,
      )
      .join("");
  if (html === victimList) return;
  const chosen = $("victim").value;
  $("victim").innerHTML = victimList = html;
  $("victim").value = people[chosen] ? chosen : "";
}
$("remove").onclick = async () => {
  const id = $("victim").value;
  if (!id) return say("Choose a user first.");
  if (
    !confirm(
      `Remove ${people[id].name}? Their break history will be permanently deleted.`,
    )
  )
    return;
  $("remove").disabled = true;
  try {
    await rpc("brb_delete_user", { t: token, target: id });
    await refresh();
    say("User removed.");
  } catch (e) {
    say("Not removed: " + e.message);
  }
  $("remove").disabled = false;
};
async function punch(start) {
  if (busy || !me) return;
  busy = true;
  render();
  try {
    await rpc("brb_punch", { t: token, go_out: start });
    await refresh();
  } catch (e) {
    say("Not saved: " + e.message);
  }
  busy = false;
  render();
}
$("brb").onclick = () => punch(true);
$("back").onclick = () => punch(false);
$("swap").onclick = () => {
  signing = !signing;
  $("extra").hidden = !signing;
  $("authTitle").textContent = signing ? "Create an account" : "Log in";
  $("submit").textContent = signing ? "Create account" : "Log in";
  $("swap").textContent = signing ? "I have an account" : "Create an account";
  say("");
};
$("submit").onclick = async () => {
  const name = $("name").value.trim(),
    pass = $("pass").value;
  if (!name || pass.length < 6)
    return say("Enter a virtual name and a password of at least 6 characters.");
  const p = { name, pass };
  if (signing) {
    for (const k of ["team", "company", "reports", "manager", "shift", "code"])
      p[k] = $(k).value.trim();
    if (Object.values(p).some((v) => !v)) return say("Fill in every field.");
  }
  $("submit").disabled = true;
  try {
    token = signing
      ? await rpc("brb_signup", { p })
      : await rpc("brb_login", { n: name, pw: pass });
    store.set(token);
    $("pass").value = "";
    await refresh();
  } catch (e) {
    say(e.message);
  }
  $("submit").disabled = false;
};
$("out").onclick = () => {
  drop();
  say("");
};
$("q").oninput = $("ft").onchange = $("fs").onchange = render;
$("csv").onclick = async () => {
  const q = (v) => {
    v = String(v ?? "");
    if (/^[=+\-@]/.test(v)) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  };
  const rows = [
    [
      "Name",
      "Team",
      "Company",
      "Reporting under",
      "Line manager",
      "Total today",
      "Over",
      "Breaks",
      "Longest",
      "Average",
      "Last 7 days",
    ],
    ...shown().map((p) => {
      const c = calc(p);
      return [
        p.name,
        p.team,
        p.company,
        p.reports,
        p.manager,
        fmt(c.total),
        fmt(c.over),
        c.n,
        fmt(c.max),
        fmt(c.avg),
        fmt(c.week),
      ];
    }),
  ];
  try {
    await dl.save({
      filename: "brb-report.csv",
      data: rows.map((r) => r.map(q).join(",")).join("\n"),
    });
  } catch (e) {
    say("Download cancelled or unavailable.");
  }
};
const localDl = {
  save: async ({ filename, data }) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + data], { type: "text/csv" }),
    );
    a.download = filename;
    a.click();
  },
};
dl = localDl;
$("csv").hidden = false;
say("");
refresh();
setInterval(render, 1000);
setInterval(refresh, 5000);
