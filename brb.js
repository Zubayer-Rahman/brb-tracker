const $ = (i) => document.getElementById(i),
  LIMIT = 36e5,
  H = 36e5;
let db,
  dl,
  people = {},
  me = null,
  signing = false,
  busy = false,
  loaded = false;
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
      return localStorage.getItem("brbMe");
    } catch (e) {
      return null;
    }
  },
  set(v) {
    try {
      v ? localStorage.setItem("brbMe", v) : localStorage.removeItem("brbMe");
    } catch (e) {}
  },
};
const idOf = (n) =>
  "u" +
  [...new TextEncoder().encode(n.trim().toLowerCase())]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
async function hash(pw, salt) {
  const k = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pw),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const b = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 100000,
      hash: "SHA-256",
    },
    k,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(b)));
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
async function punch(start) {
  const u = people[me];
  if (busy || !u || !!calc(u).open === start) return;
  busy = true;
  render();
  const now = Date.now(),
    old = (u.breaks || []).filter((b) => !b[1] || now - b[0] < 35 * 24 * H);
  const breaks = start
    ? [...old, [now, 0]]
    : old.map((b) => (b[1] ? b : [b[0], now]));
  try {
    await db.doc("accounts/" + me).update({ breaks });
    people[me] = { ...u, breaks };
    say(start ? "Break started." : "Welcome back.");
  } catch (e) {
    say("That didn’t save. Check that the browser allows storage.");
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
    pw = $("pass").value;
  if (!name || pw.length < 6)
    return say("Enter a virtual name and a password of at least 6 characters.");
  $("submit").disabled = true;
  try {
    const id = idOf(name),
      ref = db.doc("accounts/" + id),
      snap = await ref.get();
    if (signing) {
      const f = {};
      for (const k of ["team", "company", "reports", "manager", "shift"])
        f[k] = $(k).value.trim();
      if (snap.exists) say("That name is taken. Log in or choose another.");
      else if (Object.values(f).some((v) => !v)) say("Fill in every field.");
      else {
        const salt = crypto.randomUUID(),
          doc = {
            name,
            salt,
            hash: await hash(pw, salt),
            ...f,
            breaks: [],
          };
        await ref.set(doc);
        people[id] = doc;
        me = id;
        store.set(id);
        say("Account created.");
      }
    } else if (
      snap.exists &&
      (await hash(pw, snap.data().salt)) === snap.data().hash
    ) {
      people[id] = snap.data();
      me = id;
      store.set(id);
      say("");
    } else say("Name or password doesn’t match.");
  } catch (e) {
    say(
      "Couldn’t save or read. Check your connection and access, then try again.",
    );
  }
  $("pass").value = "";
  $("submit").disabled = false;
  teams();
  render();
};
$("out").onclick = () => {
  me = null;
  store.set(null);
  say("");
  render();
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
// Office version: data is saved in this browser on this computer
const KEY = "brbData",
  read = () => JSON.parse(localStorage.getItem(KEY) || "{}");
let notify = () => {};
const write = (d) => {
  localStorage.setItem(KEY, JSON.stringify(d));
  notify();
};
const localDb = {
  doc(path) {
    const id = path.split("/")[1];
    return {
      get: async () => {
        const d = read()[id];
        return { exists: !!d, data: () => d };
      },
      set: async (v) => {
        const d = read();
        d[id] = v;
        write(d);
      },
      update: async (v) => {
        const d = read();
        d[id] = { ...d[id], ...v };
        write(d);
      },
    };
  },
  collection() {
    return {
      onSnapshot(cb, err) {
        notify = () => {
          try {
            cb({
              docs: Object.entries(read()).map(([id, v]) => ({
                id,
                data: () => v,
              })),
            });
          } catch (e) {
            err(e);
          }
        };
        addEventListener("storage", notify);
        notify();
      },
    };
  },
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
(() => {
  db = localDb;
  db.collection("accounts").onSnapshot(
    (s) => {
      people = {};
      s.docs.forEach((d) => (people[d.id] = d.data()));
      if (!loaded) {
        loaded = true;
        me = store.get();
        say("");
      }
      teams();
      render();
    },
    () => say("Lost the connection to team data. Reload the page."),
  );
  setInterval(render, 1000);
  dl = localDl;
  $("csv").hidden = false;
})();
