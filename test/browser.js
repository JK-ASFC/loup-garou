// Essais dans un vrai navigateur, avec un faux serveur temps réel (rien ne sort de l'ordinateur) :
//   node test/browser.js [scénario…]        SHOTS=dossier pour garder des captures
// Demande Playwright et Chromium.
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, ".."), SHOTS = process.env.SHOTS;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
let base, browser, errors = [];

/* ---------- Faux Supabase Realtime (canaux, présence, diffusion) ---------- */
const topics = new Map();
let refs = 0;
const members = (t) => topics.get(t) || topics.set(t, new Map()).get(t);
const say = (ws, topic, event, payload, ref) => { try { ws.send(JSON.stringify({ topic, event, payload, ref: ref || null })); } catch (e) { /* fermé */ } };
const cast = (topic, event, payload, but) => members(topic).forEach((m, ws) => { if (ws !== but) say(ws, topic, "broadcast", { type: "broadcast", event, payload }); });
function leave(ws, topic) {
  const l = members(topic), m = l.get(ws);
  if (!m) return;
  l.delete(ws);
  if (m.meta) l.forEach((o, w) => say(w, topic, "presence_diff", { joins: {}, leaves: { [m.key]: { metas: [m.meta] } } }));
}
function socket(ws) {
  ws.onMessage((raw) => {
    const m = JSON.parse(raw), t = m.topic;
    if (m.event === "phx_join") {
      leave(ws, t);
      const state = {};
      members(t).forEach((o) => { if (o.meta) (state[o.key] = state[o.key] || { metas: [] }).metas.push(o.meta); });
      members(t).set(ws, { key: m.payload.config.presence.key || "anon" });
      say(ws, t, "phx_reply", { status: "ok", response: {} }, m.ref);
      say(ws, t, "presence_state", state);
    } else if (m.event === "presence") {
      const me = members(t).get(ws);
      if (!me) return;
      me.meta = Object.assign({}, m.payload.payload, { phx_ref: "r" + ++refs });
      members(t).forEach((o, w) => say(w, t, "presence_diff", { joins: { [me.key]: { metas: [me.meta] } }, leaves: {} }));
    } else if (m.event === "broadcast") cast(t, m.payload.event, m.payload.payload, ws);
    else if (m.event === "phx_leave") leave(ws, t);
    else if (m.event === "heartbeat") say(ws, t, "phx_reply", { status: "ok", response: {} }, m.ref);
  });
  ws.onClose(() => topics.forEach((l, t) => leave(ws, t)));
}

/* ---------- Téléphones ---------- */
async function phone(name, opt = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 800 }, locale: "fr-FR" }, opt));
  ctx.setDefaultTimeout(8000);
  await ctx.addInitScript((n) => {
    if (n && !localStorage.getItem("lg.me")) localStorage.setItem("lg.testname", n);
    window.confirm = () => true;
    window.speechSynthesis && (window.speechSynthesis.speak = (u) => setTimeout(() => u.onend && u.onend(), 50));
  }, name);
  await ctx.routeWebSocket(/realtime\/v1\/websocket/, socket);
  await ctx.route(/realtime\/v1\/api\/broadcast/, async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    JSON.parse(r.request().postData()).messages.forEach((m) => cast("realtime:" + m.topic, m.event, m.payload));
    return r.fulfill({ status: 202, body: "", headers: { "access-control-allow-origin": "*" } });
  });
  const p = await ctx.newPage();
  p.who = name;
  p.on("pageerror", (e) => errors.push(`${name} : ${e.message}\n${(e.stack || "").split("\n")[1] || ""}`));
  p.on("console", (m) => { if (m.type() === "error" && !/ERR_|Failed to load/.test(m.text())) errors.push(`${name} : ${m.text()}`); });
  return p;
}
const click = async (p, sel) => { const l = p.locator(sel).first(); await l.waitFor({ state: "attached" }); await l.evaluate((e) => e.click()); };
const has = (p, sel) => p.locator(sel).count().then((n) => n > 0);
const shot = async (p, n) => { if (SHOTS) { await wait(700); await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: false }); } };
const ok = (c, msg) => { if (!c) throw new Error(msg); console.log("   ✓", msg); };
const until = async (f, msg, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await f().catch(() => false)) return ok(true, msg); await wait(250); } throw new Error("Délai dépassé : " + msg); };

async function room(n, { settings, before } = {}) {
  const host = await phone("Hôte");
  await host.goto(base);
  await host.fill("#nameIn", "Hôte");
  await click(host, '[data-a="create"]');
  await host.locator(".code-tiles").waitFor();
  const code = (await host.locator(".tb-code").innerText()).trim();
  const l = [host];
  for (let i = 1; i < n; i++) {
    const p = await phone("J" + i);
    await p.goto(base + "?c=" + code);
    await p.fill("#nameIn", "J" + i);
    await click(p, '[data-a="join"]');
    l.push(p);
  }
  await until(async () => (await host.locator(".plist .pl").count()) === n, `${n} joueurs dans la salle`);
  if (before) await before(host, l, code);
  if (settings) await settings(host);
  return { host, l, code };
}
const toggle = (p, k) => p.evaluate((k2) => { const e = document.querySelector(`[data-a="toggle"][data-k2="${k2}"]`); if (!e) throw new Error("réglage absent " + k2); if (!e.checked) e.click(); }, k);

// Un joueur automatique : fait la première chose possible à l'écran
async function play(p) {
  return p.evaluate(() => {
    const vis = (e) => e && !e.disabled;
    const q = (s) => [...document.querySelectorAll("#view " + s)].filter(vis);
    const first = (...l) => { for (const s of l) { const e = q(s)[0]; if (e) { e.click(); return s; } } return ""; };
    if (q('[data-a="flip"]')[0] && !q('[data-a="ready"]')[0]) return first('[data-a="flip"]');
    const sec = document.querySelector("#view .secret-act [data-hold]");
    if (sec && document.querySelector('.secret-act [data-a="ready"][disabled]')) { sec.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true })); window.dispatchEvent(new PointerEvent("pointerup")); return "secret"; }
    const rd = q('[data-a="ready"]').find((e) => !e.classList.contains("btn-on"));
    if (rd) { rd.click(); return "ready"; }
    const t = q(".tile[data-a]").filter((e) => ["sel", "sel2", "vote", "wolfvote"].includes(e.dataset.a)), kind = t.length ? t[0].dataset.a : "";
    const on = t.filter((e) => e.classList.contains("sel")).length, free = t.filter((e) => !e.classList.contains("sel"));
    if (free.length && on < (kind === "sel2" ? 2 : 1)) { free[kind === "wolfvote" ? 0 : Math.floor(Math.random() * free.length)].click(); return "tile"; }
    return first('[data-a="confirm"]', '[data-a="decoy"]', '[data-a="w-done"]', '[data-a="pick-none"]', '[data-a="pass"]');
  }).catch(() => "");
}
const phase = (p) => p.evaluate(() => document.body.dataset.phase);
async function playUntil(l, stop, ms = 150000) {
  const end = Date.now() + ms;
  let said = 0;
  while (Date.now() < end) {
    if (process.env.DEBUG && Date.now() - said > 5000) { said = Date.now(); console.log("     ", (await l[0].evaluate(() => document.querySelector("#view").innerText).catch(() => "")).replace(/\s+/g, " ").slice(0, 220)); }
    for (const p of l) if (!p.isClosed()) await play(p);
    if (await stop()) return true;
    await wait(200);
  }
  return false;
}
const closeAll = async (l) => { for (const p of l) await p.context().close().catch(() => {}); };

module.exports = { phone, room, play, playUntil, phase, click, has, shot, ok, until, wait, toggle, closeAll, base: () => base };

/* ---------- Scénarios ---------- */
const TESTS = {};
fs.readdirSync(path.join(__dirname, "browser")).sort().forEach((f) => Object.assign(TESTS, require("./browser/" + f)));

(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f));
  }).listen(0);
  base = `http://localhost:${srv.address().port}/`;
  browser = await chromium.launch();
  let bad = 0;
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TESTS);
  for (const k of names) {
    console.log("▶", k);
    errors = [];
    try { await TESTS[k](); if (errors.length) throw new Error("erreurs de page :\n" + [...new Set(errors)].join("\n")); }
    catch (e) { bad++; console.log("   ✗", e.message, [...new Set(errors)].slice(0, 6).join("\n")); }
    for (const c of browser.contexts()) await c.close().catch(() => {});
    topics.clear();
  }
  await browser.close(); srv.close();
  console.log(bad ? `${bad} scénario(s) en échec` : "Tout est bon");
  process.exit(bad ? 1 : 0);
})();
