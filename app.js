const SB_URL = "https://gxoaqrrtbjfphrkygsug.supabase.co",
  SB_KEY = "sb_publishable_uYFOUzeCTrP8PWIcJh-MvQ_sCbluixJ";
const $ = (i) => document.getElementById(i),
  H = 36e5;
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const fmt = (ms) => {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m ${s % 60}s`;
};
const say = (t) => ($("msg").textContent = t);
let token = localStorage.getItem("brbToken"),
  D = null,
  view = "dash",
  sel = null,
  off = 0,
  mode = "emp",
  signing = false;

async function rpc(fn, body) {
  const r = await fetch(SB_URL + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: { apikey: SB_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const t = await r.text(),
    d = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(d?.message || "Server error");
  return d;
}
async function api(act = "data", p = {}) {
  const t = token,
    d = await rpc("brb_app", { t, act, p });
  if (t !== token) return;
  D = d;
  off = Date.now() - d.now;
}
const now = () => Date.now() - off;
const mine = () => D.users.find((u) => u.id === D.me);
function calc(u) {
  const day = (t) => new Date(t - (parseInt(u.shift) - 3) * H).toDateString();
  const days = {};
  let open = null;
  for (const [a, b] of u.breaks) {
    if (!b) open = a;
    const k = day(b ? a : now());
    days[k] = (days[k] || 0) + (b || now()) - a;
  }
  const week = [...Array(7)].map((_, i) => {
    const t = now() - (6 - i) * 24 * H;
    return {
      label: new Date(day(t)).toLocaleDateString([], { weekday: "short" }),
      ms: days[day(t)] || 0,
    };
  });
  const today = days[day(now())] || 0;
  return {
    open,
    today,
    week,
    sum: week.reduce((a, d) => a + d.ms, 0),
    over: Object.values(days).filter((v) => v > H).length,
    count: u.breaks.filter(([a, b]) => !b || day(a) === day(now())).length,
  };
}
const stats = (list) =>
  `<div class="grid">${list.map(([l, v]) => `<div class="stat"><span>${l}</span><b>${v}</b></div>`).join("")}</div>`;
const card = (title, html) => `<section><h2>${title}</h2>${html}</section>`;
const table = (head, rows) =>
  `<div class="wrap"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.join("") || "<tr><td>Nothing yet</td></tr>"}</table></div>`;
const field = (id, label, value = "", type = "text") =>
  `<label>${label}<input id="${id}" type="${type}" value="${esc(value)}"></label>`;
const button = (act, label, cls = "") =>
  `<button class="${cls}" data-act="${act}">${label}</button>`;
const values = (ids) =>
  Object.fromEntries(ids.map((k) => [k, $("f_" + k).value.trim()]));
const PROFILE = [
  "name",
  "title",
  "phone",
  "intro",
  "reports",
  "manager",
  "shift",
];
const LABEL = {
  name: "Virtual name",
  title: "Job title",
  phone: "Phone",
  team: "Team",
  company: "Company / LLC",
  reports: "Reporting under",
  manager: "Line manager",
  shift: "Shift starts",
  pass: "Temporary password",
};
const form = (ids, u = {}) =>
  `<div class="grid">${ids
    .filter((k) => k !== "intro")
    .map((k) =>
      field(
        "f_" + k,
        LABEL[k],
        u[k] ?? (k === "shift" ? "09:00" : ""),
        k === "shift" ? "time" : k === "pass" ? "password" : "text",
      ),
    )
    .join("")}</div>` +
  (ids.includes("intro")
    ? `<label>About me<textarea id="f_intro" rows="3" maxlength="500">${esc(u.intro)}</textarea></label>`
    : "");
const profileHead = (u) =>
  `<div class="row"><div class="avatar">${esc(u.name[0])}</div><div><h2>${esc(u.name)}</h2><div class="mut">${esc(u.title || "Team member")} · ${esc(u.team)} · ${esc(u.company)}</div><div>${esc(u.intro || "No introduction yet.")}</div></div></div>`;
const weekChart = (c) =>
  `<div class="bars">${c.week.map((d) => `<div>${Math.round(d.ms / 6e4)}m<i style="height:${Math.min(90, (d.ms / H) * 60)}px"></i>${d.label}</div>`).join("")}</div>`;
const history = (u, edit) =>
  table(
    ["Out", "Back", "Duration"],
    [...u.breaks]
      .reverse()
      .slice(0, 30)
      .map(
        ([a, b, id]) =>
          `<tr><td>${new Date(a).toLocaleString()}</td><td>${b ? new Date(b).toLocaleString() : "On break"}</td><td>${fmt((b || now()) - a)}</td>${edit ? `<td><button data-edit="${id}">Edit</button> <button data-del="${id}">Delete</button></td>` : ""}</tr>`,
      ),
  );
const people = (list, admin) =>
  table(
    [
      "Name",
      "Team",
      "Status",
      "Today",
      "Last 7 days",
      ...(admin ? ["Days over (30d)", "Flags", "Approved"] : []),
    ],
    list.map((u) => {
      const c = calc(u);
      return `<tr ${admin ? `data-id="${u.id}"` : ""}><td>${esc(u.name)}</td><td>${esc(u.team)}</td><td class="${c.open ? "warn" : ""}">${c.open ? "On break" : "Working"}</td><td class="${c.today > H ? "bad" : ""}">${fmt(c.today)}</td><td>${fmt(c.sum)}</td>${admin ? `<td>${c.over}</td><td>${u.flags.length || ""}</td><td>${u.approved ? "Yes" : "<b class='warn'>Pending</b>"}</td>` : ""}</tr>`;
    }),
  );

const pages = {
  dash() {
    if (D.admin) {
      const all = D.users.map((u) => ({ u, c: calc(u) })),
        teams = [...new Set(D.users.map((u) => u.team))];
      return (
        card(
          "Overview",
          stats([
            ["Employees", all.length],
            ["On break now", all.filter((x) => x.c.open).length],
            ["Over limit today", all.filter((x) => x.c.today > H).length],
            ["Waiting for approval", D.users.filter((u) => !u.approved).length],
          ]),
        ) +
        card(
          "Teams",
          table(
            ["Team", "People", "On break", "Break time today"],
            teams.map((t) => {
              const g = all.filter((x) => x.u.team === t);
              return `<tr><td>${esc(t)}</td><td>${g.length}</td><td>${g.filter((x) => x.c.open).length}</td><td>${fmt(g.reduce((a, x) => a + x.c.today, 0))}</td></tr>`;
            }),
          ),
        ) +
        card(
          "On break right now",
          people(all.filter((x) => x.c.open).map((x) => x.u)),
        )
      );
    }
    const u = mine(),
      c = calc(u),
      limit = (+D.prefs.warn || 50) * 6e4;
    return (
      `<div class="cols">${card(
        c.open ? "You’re on break" : "You’re working",
        `<h2 id="timer">${c.open ? fmt(now() - c.open) : ""}</h2><div class="row">${c.open ? button("back", "Back", "big go") : button("brb", "BRB", "big go")}</div><progress max="60" value="${c.today / 6e4}"></progress>${c.today >= limit ? `<p class="bad">${c.today > H ? "You’re over your break hour." : "You’re close to your break limit."}</p>` : ""}` +
          stats([
            ["Used today", fmt(c.today)],
            ["Left today", fmt(H - c.today)],
            ["Breaks today", c.count],
            ["Days over (30d)", c.over],
          ]),
      )}${card("Last 7 days", weekChart(c) + `<p>Total: ${fmt(c.sum)}</p>`)}</div>` +
      card(
        "My team: " + esc(u.team),
        u.approved
          ? people(D.users)
          : "<p>An admin needs to approve your account before you can see your team.</p>",
      ) +
      card("My break history", history(u))
    );
  },
  people() {
    const u = D.users.find((x) => x.id === sel);
    let html = card(
      "All employees (click a name to manage)",
      people(D.users, true),
    );
    if (u)
      html += card(
        "Manage " + esc(u.name),
        profileHead(u) +
          form(
            [
              "name",
              "title",
              "phone",
              "team",
              "company",
              "reports",
              "manager",
              "shift",
              "intro",
            ],
            u,
          ) +
          `<label><input id="approved" type="checkbox" style="display:inline;width:auto" ${u.approved ? "checked" : ""}> Approved to see their team</label><div class="row">${button("save", "Save changes", "go")}${button("end", "End current break")}${button("remove", "Remove employee", "bad")}</div>
      <div class="row"><input id="pass" type="password" placeholder="New password">${button("reset", "Reset password")}</div>
      <div class="row"><input id="note" placeholder="Flag reason">${button("flag", "Add flag")}${button("unflag", "Clear flags")}</div><ul>${u.flags.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
      <h2>Break records</h2><input id="bid" type="hidden"><div class="row"><label>Out<input id="start" type="datetime-local"></label><label>Back<input id="end" type="datetime-local"></label>${button("break", "Save break")}</div>${history(u, true)}`,
      );
    return html;
  },
  add: () =>
    card(
      "Add employee",
      form(["name", "pass", "team", "company", "reports", "manager", "shift"]) +
        `<div class="row">${button("add", "Add employee", "go")}</div>`,
    ),
  log: () =>
    card(
      "Admin activity",
      table(
        ["When", "Admin", "Action", "Employee"],
        D.log.map(
          (a) =>
            `<tr><td>${new Date(a.at).toLocaleString()}</td><td>${esc(a.by_name)}</td><td>${esc(a.action)}</td><td>${esc(a.target)}</td></tr>`,
        ),
      ),
    ),
  profile: () => {
    const u = mine();
    return card(
      "My profile",
      profileHead(u) +
        form(PROFILE, u) +
        `<p class="mut">Team and company can only be changed by an admin.</p>${button("profile", "Save profile", "go")}`,
    );
  },
  settings: () =>
    (D.admin
      ? ""
      : card(
          "Preferences",
          `<label>Theme<select id="theme">${["", "light", "dark"].map((v) => `<option value="${v}" ${D.prefs.theme === v ? "selected" : ""}>${v || "Match device"}</option>`).join("")}</select></label>${field("warn", "Warn me after (minutes)", D.prefs.warn || 50, "number")}<div class="row">${button("prefs", "Save preferences", "go")}</div>`,
        )) +
    card(
      "Change password",
      field("old", "Current password", "", "password") +
        field("new", "New password (8+ characters)", "", "password") +
        `<div class="row">${button("password", "Change password", "go")}</div>`,
    ),
};
function render() {
  $("auth").hidden = !!D;
  $("nav").hidden = $("out").hidden = !D;
  document.documentElement.dataset.theme = D?.prefs.theme || "";
  if (!D) {
    $("view").innerHTML = "";
    $("who").textContent = "";
    return;
  }
  $("who").textContent = D.admin ? "Admin" : mine().name;
  const tabs = D.admin
    ? {
        dash: "Dashboard",
        people: "Employees",
        add: "Add employee",
        log: "Activity",
        settings: "Settings",
      }
    : { dash: "Dashboard", profile: "My profile", settings: "Settings" };
  $("nav").innerHTML = Object.entries(tabs)
    .map(
      ([k, v]) =>
        `<button data-v="${k}" class="${k === view ? "on" : ""}">${v}</button>`,
    )
    .join("");
  $("view").innerHTML = pages[view]();
}
function authForm() {
  const admin = mode === "admin";
  $("auth").innerHTML =
    `<nav><button data-mode="emp" class="${admin ? "" : "on"}">Employee login</button><button data-mode="admin" class="${admin ? "on" : ""}">Admin login</button></nav>` +
    field("user", admin ? "Admin username" : "Virtual name") +
    field("pw", "Password", "", "password") +
    (signing && !admin
      ? form(["team", "company", "reports", "manager", "shift"]) +
        field("code", "Company code")
      : "") +
    `<div class="row">${button("login", signing && !admin ? "Create account" : "Log in", "go")}${admin ? "" : button("swap", signing ? "I have an account" : "Create an account")}</div>`;
}
function signOut() {
  token = null;
  D = null;
  sel = null;
  view = "dash";
  signing = false;
  localStorage.removeItem("brbToken");
  authForm();
  render();
}
async function act(a) {
  if (a === "swap") {
    signing = !signing;
    return authForm();
  }
  if (a === "login") {
    const name = $("user").value.trim(),
      pass = $("pw").value;
    token =
      signing && mode === "emp"
        ? await rpc("brb_signup", {
            p: {
              name,
              pass,
              code: $("code").value.trim(),
              ...values(["team", "company", "reports", "manager", "shift"]),
            },
          })
        : await rpc("brb_login", { n: name, pw: pass });
    await api();
    if (D.admin !== (mode === "admin")) {
      const m = D.admin
        ? "Use the Admin login tab."
        : "This is not an admin account.";
      signOut();
      return say(m);
    }
    localStorage.setItem("brbToken", token);
    view = "dash";
    say("");
    return render();
  }
  if (a === "brb" || a === "back") {
    await rpc("brb_punch", { t: token, go_out: a === "brb" });
    await api();
    return render();
  }
  let p = {};
  if (a === "profile") p = values(PROFILE);
  else if (a === "add")
    p = values([
      "name",
      "pass",
      "team",
      "company",
      "reports",
      "manager",
      "shift",
    ]);
  else if (a === "prefs")
    p = { theme: $("theme").value, warn: $("warn").value };
  else if (a === "password") p = { old: $("old").value, new: $("new").value };
  else {
    p = { id: sel };
    if (a === "save")
      p = {
        ...p,
        ...values([
          "name",
          "title",
          "phone",
          "team",
          "company",
          "reports",
          "manager",
          "shift",
          "intro",
        ]),
        approved: $("approved").checked,
      };
    if (a === "reset") p.pass = $("pass").value;
    if (a === "flag") {
      p.note = $("note").value.trim();
      if (!p.note) return say("Write a reason first.");
    }
    if (a === "break") {
      if (!$("start").value || !$("end").value) return say("Enter both times.");
      p = {
        ...p,
        bid: $("bid").value,
        start: new Date($("start").value).toISOString(),
        end: new Date($("end").value).toISOString(),
      };
    }
    if (
      ["remove", "unflag"].includes(a) &&
      !confirm("This can’t be undone. Continue?")
    )
      return;
  }
  await api(a, p);
  if (a === "remove") sel = null;
  render();
  say("Saved.");
}
const run = (a) => act(a).catch((e) => say(e.message));
document.onclick = async (e) => {
  const b = e.target.closest("button"),
    row = e.target.closest("tr[data-id]");
  if (row) {
    sel = row.dataset.id;
    say("");
    return render();
  }
  if (!b) return;
  if (b.id === "out") return signOut();
  if (b.dataset.mode) {
    mode = b.dataset.mode;
    signing = false;
    say("");
    return authForm();
  }
  if (b.dataset.v) {
    view = b.dataset.v;
    say("");
    return render();
  }
  if (b.dataset.edit) {
    const [a, z] = D.users
      .find((u) => u.id === sel)
      .breaks.find((x) => x[2] == b.dataset.edit);
    const local = (t) =>
      t
        ? new Date(t - new Date(t).getTimezoneOffset() * 6e4)
            .toISOString()
            .slice(0, 16)
        : "";
    $("bid").value = b.dataset.edit;
    $("start").value = local(a);
    $("end").value = local(z);
    return $("start").focus();
  }
  if (b.dataset.del) {
    if (confirm("Delete this break record?")) {
      await api("unbreak", { id: sel, bid: b.dataset.del }).catch((x) =>
        say(x.message),
      );
      render();
    }
    return;
  }
  if (b.dataset.act) {
    b.disabled = true;
    await run(b.dataset.act);
    b.disabled = false;
  }
};
async function poll() {
  if (!token || !D) return;
  try {
    await api();
    if (view === "dash" && D) render();
  } catch (e) {
    if (/log in again/.test(e.message)) signOut();
    say(e.message);
  }
}
setInterval(poll, 5000);
setInterval(() => {
  if (D && !D.admin && view === "dash") {
    const c = calc(mine());
    if (c.open) $("timer").textContent = fmt(now() - c.open);
  }
}, 1000);
authForm();
if (token)
  api()
    .then(render)
    .catch(() => signOut());
else render();
