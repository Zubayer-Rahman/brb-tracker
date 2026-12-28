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
  signing = false,
  shownKey = "";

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
  const lens = u.breaks
    .filter(([a, b]) => !b || day(a) === day(now()))
    .map(([a, b]) => (b || now()) - a);
  return {
    days,
    day,
    lens,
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
  `<div class="row">${face(u)}<div><h2>${esc(u.name)}</h2><div class="mut">${esc(u.title || "Team member")} · ${esc(u.team)} · ${esc(u.company)}</div><div>${esc(u.intro || "No introduction yet.")}</div></div></div>`;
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
      return `<tr ${admin ? `data-id="${u.id}"` : ""}><td>${face(u, "mini")}${esc(u.name)}</td><td>${esc(u.team)}</td><td class="${c.open ? "warn" : ""}">${c.open ? "On break" : "Working"}</td><td class="${c.today > H ? "bad" : ""}">${fmt(c.today)}</td><td>${fmt(c.sum)}</td>${admin ? `<td>${c.over}</td><td>${u.flags.length || ""}</td><td>${u.approved ? "Yes" : "<b class='warn'>Pending</b>"}</td>` : ""}</tr>`;
    }),
  );

const pages = {
  dash() {
    const bars = (list) =>
      `<div class="bars">${list.map((d) => `<div>${Math.round(d.ms / 6e4)}m<i style="height:${list.length && d.ms ? Math.max(4, (d.ms / Math.max(...list.map((x) => x.ms))) * 90) : 2}px"></i>${d.label}</div>`).join("")}</div>`;
    const hello = ["Good morning", "Good afternoon", "Good evening"][
      new Date().getHours() < 12 ? 0 : new Date().getHours() < 17 ? 1 : 2
    ];
    if (D.admin) {
      if (!D.users.length)
        return card(
          hello,
          "<p>No employees yet. Use Add employee to create the first one.</p>",
        );
      const all = D.users.map((u) => ({ u, c: calc(u) })),
        teams = [...new Set(D.users.map((u) => u.team))];
      const total = all.reduce((a, x) => a + x.c.today, 0),
        out = all.filter((x) => x.c.open).sort((a, b) => a.c.open - b.c.open);
      const company = all[0].c.week.map((d, i) => ({
        label: d.label,
        ms: all.reduce((a, x) => a + x.c.week[i].ms, 0),
      }));
      const top = [...all].sort((a, b) => b.c.sum - a.c.sum).slice(0, 5);
      return (
        card(
          hello + ", Admin",
          stats([
            ["Employees", all.length],
            ["Working now", all.length - out.length],
            ["On break now", out.length],
            ["Over limit today", all.filter((x) => x.c.today > H).length],
            ["Break time today", fmt(total)],
            ["Average per person", fmt(total / all.length)],
            ["Flagged", all.filter((x) => x.u.flags.length).length],
            ["Waiting for approval", D.users.filter((u) => !u.approved).length],
          ]),
        ) +
        `<div class="cols">${card("Company breaks, last 7 days", bars(company))}${card(
          "Most break time this week",
          table(
            ["Name", "Team", "Total"],
            top.map(
              ({ u, c }) =>
                `<tr><td>${esc(u.name)}</td><td>${esc(u.team)}</td><td>${fmt(c.sum)}</td></tr>`,
            ),
          ),
        )}</div>` +
        card(
          "On break right now",
          table(
            ["Name", "Team", "Since", "Duration"],
            out.map(
              ({ u, c }) =>
                `<tr><td><span class="dot"></span>${esc(u.name)}</td><td>${esc(u.team)}</td><td>${new Date(c.open).toLocaleTimeString()}</td><td>${fmt(now() - c.open)}</td></tr>`,
            ),
          ),
        ) +
        card(
          "Teams",
          table(
            ["Team", "People", "On break", "Over limit", "Break time today"],
            teams.map((t) => {
              const g = all.filter((x) => x.u.team === t);
              return `<tr><td>${esc(t)}</td><td>${g.length}</td><td>${g.filter((x) => x.c.open).length}</td><td>${g.filter((x) => x.c.today > H).length}</td><td>${fmt(g.reduce((a, x) => a + x.c.today, 0))}</td></tr>`;
            }),
          ),
        )
      );
    }
    const u = mine(),
      c = calc(u),
      limit = (+D.prefs.warn || 50) * 6e4,
      pct = Math.min(100, Math.round((c.today / H) * 100));
    const used = c.week.filter((d) => d.ms),
      out = D.users.filter((x) => calc(x).open).length;
    return (
      card(
        `${hello}, ${esc(u.name)}`,
        `<div class="mut">${esc(u.title || "Team member")} · ${esc(u.team)} · Line manager: ${esc(u.manager)} · Shift starts ${esc(u.shift)}</div>`,
      ) +
      `<div class="cols">${card(c.open ? '<span class="dot"></span>You’re on break' : "You’re working", `<div class="ring ${c.today >= limit ? "hot" : ""}" style="--p:${pct}"><b>${pct}%</b></div><h2 id="timer" class="center">${c.open ? fmt(now() - c.open) : ""}</h2><div class="row center">${c.open ? button("back", "Back", "big go") : button("brb", "BRB", "big go pulse")}</div>${c.today >= limit ? `<p class="bad center">${c.today > H ? "You’re over your break hour." : "You’re close to your break limit."}</p>` : ""}`)}
      ${card(
        "Today",
        stats([
          ["Used", fmt(c.today)],
          ["Left", fmt(H - c.today)],
          ["Breaks", c.count],
          ["Longest", fmt(Math.max(0, ...c.lens))],
          ["Average", fmt(c.lens.length ? c.today / c.lens.length : 0)],
          ["Over by", fmt(c.today - H)],
        ]),
      )}</div>` +
      `<div class="cols">${card("Last 7 days", bars(c.week) + `<p>Total: ${fmt(c.sum)}</p>`)}${card(
        "My habits",
        stats([
          ["Average per break day", fmt(used.length ? c.sum / used.length : 0)],
          ["Days with breaks (7d)", used.length],
          ["Days over limit (30d)", c.over],
          ["Teammates on break", out - (c.open ? 1 : 0)],
        ]),
      )}</div>` +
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
          `<label><input id="approved" type="checkbox" style="display:inline;width:auto" ${u.approved ? "checked" : ""}> Approved to see their team</label><div class="row">${button("save", "Save changes", "go")}${button("end", "End current break")}<button id="nophoto">Remove photo</button>${button("remove", "Remove employee", "bad")}</div>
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
// Insight cards, placed under each dashboard greeting
const clockTime = (t) =>
  new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function myInsights() {
  const u = mine(),
    c = calc(u),
    left = Math.max(0, H - c.today),
    D1 = 24 * H;
  const last = [...Array(14)].map((_, i) => {
    const t = now() - (13 - i) * D1;
    return { date: new Date(t), ms: c.days[c.day(t)] || 0 };
  });
  let streak = 0;
  for (const d of [...last].reverse()) {
    if (d.ms > H) break;
    if (d.ms) streak++;
  }
  const before = last.slice(0, 7).reduce((a, d) => a + d.ms, 0),
    diff = c.sum - before;
  const tip = c.open
    ? left
      ? `Be back by <b>${clockTime(now() + left)}</b> to stay within your hour.`
      : "Your hour is used up. Press Back when you return."
    : !c.count
      ? "You haven’t taken a break yet today. A short pause helps you stay fresh."
      : left
        ? `You have room for about <b>${Math.floor(left / 6e5)}</b> more 10-minute breaks.`
        : "You’ve used today’s break time. Talk to your line manager if you need more.";
  const [h, m] = u.shift.split(":").map(Number),
    from = new Date(now()).setHours(h, m, 0, 0),
    start = from > now() ? from - D1 : from,
    span = 9 * H;
  const pos = (t) => Math.min(100, Math.max(0, ((t - start) / span) * 100));
  const marks = u.breaks
    .map(([a, b]) => [pos(a), pos(b || now())])
    .filter(([a, b]) => b > a)
    .map(
      ([a, b]) => `<i style="left:${a}%;width:${Math.max(0.6, b - a)}%"></i>`,
    )
    .join("");
  const free = D.users.filter((x) => x.id !== u.id && !calc(x).open);
  return (
    card(
      "For you right now",
      `<p>${tip}</p>` +
        stats([
          ["Within-limit streak", streak + (streak === 1 ? " day" : " days")],
          [
            "Compared with previous week",
            before
              ? `${fmt(Math.abs(diff))} ${diff > 0 ? "more" : "less"}`
              : "Not enough data",
          ],
        ]),
    ) +
    card(
      "Today’s shift timeline",
      `<div class="timeline">${marks}<em style="left:${pos(now())}%"></em></div><div class="row between mut"><span>${clockTime(start)}</span><span>9-hour view · green marks are breaks</span><span>${clockTime(start + span)}</span></div>`,
    ) +
    `<div class="cols">${card("Last 14 days", `<div class="heat">${last.map((d) => `<span class="${d.ms > H ? "over" : d.ms ? "ok" : ""}" title="${d.date.toDateString()}: ${fmt(d.ms)}">${d.date.getDate()}</span>`).join("")}</div><p class="mut">Green: within limit. Red: over. Blank: no breaks.</p>`)}
    ${card("Available teammates", u.approved ? free.map((x) => `<span class="chip">${esc(x.name)}</span>`).join("") || "<p>No teammates are free right now.</p>" : "<p>Shown after approval.</p>")}</div>`
  );
}
function adminInsights() {
  if (!D.users.length) return "";
  const all = D.users.map((u) => ({ u, c: calc(u) })),
    alerts = [];
  for (const { u, c } of all) {
    if (c.open && now() - c.open > H)
      alerts.push([
        u,
        "Break open for over an hour. Possibly forgot to press Back.",
      ]);
    else if (c.today > H)
      alerts.push([u, "Over today’s limit by " + fmt(c.today - H)]);
    if (c.over >= 3)
      alerts.push([u, `Over limit on ${c.over} days in the last 30`]);
    if (!u.approved) alerts.push([u, "Waiting for approval"]);
  }
  const hours = Array(24).fill(0);
  D.users.forEach((u) =>
    u.breaks.forEach(([a]) => hours[new Date(a).getHours()]++),
  );
  const max = Math.max(1, ...hours),
    teams = [...new Set(D.users.map((u) => u.team))];
  return (
    card(
      "Needs attention",
      table(
        ["Employee", "Reason"],
        alerts.map(
          ([u, why]) =>
            `<tr data-id="${u.id}" data-go="people"><td>${esc(u.name)}</td><td>${why}</td></tr>`,
        ),
      ),
    ) +
    `<div class="cols">${card(
      "Team availability now",
      teams
        .map((t) => {
          const g = all.filter((x) => x.u.team === t),
            ok = g.filter((x) => !x.c.open).length;
          return `<p>${esc(t)}: ${ok} of ${g.length}<progress max="${g.length}" value="${ok}"></progress></p>`;
        })
        .join(""),
    )}
    ${card("Busiest break hours (30 days)", `<div class="bars hours">${hours.map((n, i) => `<div title="${i}:00, ${n} breaks"><i style="height:${(n / max) * 90}px"></i>${i % 3 ? "&nbsp;" : i}</div>`).join("")}</div>`)}</div>`
  );
}
const basicDash = pages.dash;
pages.dash = () => {
  const extra = D.admin ? adminInsights() : myInsights();
  const h = basicDash();
  const i = D.admin
    ? h.indexOf("</section>") + 10
    : h.indexOf('<div class="cols">', h.indexOf('<div class="cols">') + 1);
  return h.slice(0, i) + extra + h.slice(i);
};
let photos = {},
  photoTimer;
const face = (u, cls = "avatar") =>
  photos[u.id]
    ? `<img class="${cls}" src="${photos[u.id]}" alt="">`
    : `<span class="${cls}">${esc(u.name[0])}</span>`;
function showPic() {
  $("pic").innerHTML = photos[D.me]
    ? `<img src="${photos[D.me]}" alt="">`
    : "📷";
}
async function loadPhotos() {
  if (!D) return;
  try {
    photos = await rpc("brb_photos", { t: token });
    if (D) {
      showPic();
      if (view === "dash") render();
    }
  } catch (e) {}
}
async function savePhoto(img, target = null) {
  try {
    await rpc("brb_photo", { t: token, img, target });
    await loadPhotos();
    render();
    say("Picture updated.");
  } catch (e) {
    say(e.message);
  }
}
$("file").onchange = async () => {
  const f = $("file").files[0];
  $("file").value = "";
  if (!f) return;
  try {
    const bmp = await createImageBitmap(f),
      side = Math.min(bmp.width, bmp.height),
      c = document.createElement("canvas");
    c.width = c.height = 160;
    c.getContext("2d").drawImage(
      bmp,
      (bmp.width - side) / 2,
      (bmp.height - side) / 2,
      side,
      side,
      0,
      0,
      160,
      160,
    );
    await savePhoto(c.toDataURL("image/jpeg", 0.8));
  } catch (e) {
    say("Choose a JPG or PNG picture.");
  }
};
function render() {
  $("auth").hidden = !!D;
  $("nav").hidden = $("out").hidden = $("burger").hidden = $("pic").hidden = !D;
  if (D && !photoTimer) {
    photoTimer = setInterval(loadPhotos, 60000);
    loadPhotos();
  }
  if (D) showPic();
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
  const key = D.admin + view;
  if (key !== shownKey) {
    shownKey = key;
    $("view").classList.add("enter");
    setTimeout(() => $("view").classList.remove("enter"), 900);
  }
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
  clearInterval(photoTimer);
  photoTimer = null;
  photos = {};
  $("nav").classList.remove("open");
  shownKey = "";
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
    if (row.dataset.go) view = row.dataset.go;
    sel = row.dataset.id;
    say("");
    return render();
  }
  if (!b) return $("nav").classList.remove("open");
  if (b.id !== "burger") $("nav").classList.remove("open");
  if (b?.id === "burger")
    return b.setAttribute("aria-expanded", $("nav").classList.toggle("open"));
  if (b.id === "pic") return $("file").click();
  if (b.id === "nophoto") return savePhoto("", sel);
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
